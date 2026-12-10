// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title QguardLedger
/// @notice Public record of TLS key-exchange observations made by QuantGuard probers.
///
/// A prober is any address that publishes an ML-DSA-44 (NIST FIPS 204) public key here. Once per UTC day ("window") a
/// prober posts one round: the Merkle root of its per-host results, the number of results, and the full result bundle
/// as calldata (not stored; only its keccak256 is kept). The ML-DSA signature over the round digest travels inside the
/// bundle and is checked off chain, in the browser or by anyone's script. This contract does NOT verify ML-DSA: it binds
/// a round to the key the prober published, to its window and to its root, so a result cannot be changed afterwards.
///
/// When two probers report a different result for the same host in the same window, anyone can submit both leaves with
/// their Merkle proofs; the contract checks both proofs against the anchored roots and records a dispute. A dispute means
/// "two probers saw different things", which also happens honestly (regional CDNs, a change during the day).
///
/// Becoming a prober locks a bond of BOND (0.005 ETH). It is not a reward and nobody can take it: it only makes a crowd of
/// throwaway probers (and a flood of disputes) cost locked capital. The prober gets it back with withdrawBond() once it
/// has retired and BOND_DELAY has passed. Nothing is ever slashed, because the contract cannot tell which handshake is right.
///
/// Time is block.timestamp only: on this Arbitrum-based chain block.number inside the EVM is the parent-chain block, so it
/// is not stored. The Robinhood Chain block of each round is the block of its RoundPosted log.
///
/// No owner, no admin, no upgrade, no pause, no fee. Every function is open to every address on equal terms.
contract QguardLedger {
    // ------------------------------------------------------------------------------------------------ constants

    /// @notice Length of one window: one UTC day.
    uint64 public constant WINDOW = 1 days;
    /// @notice A round for the previous window is still accepted during this grace period after the window ends.
    uint64 public constant GRACE = 1 hours;
    /// @notice ML-DSA-44 public key length in bytes (FIPS 204, Table 2).
    uint256 public constant PK_LENGTH = 1312;
    /// @notice Most results one round may carry.
    uint16 public constant MAX_COUNT = 512;
    /// @notice Largest result bundle accepted, in bytes.
    uint256 public constant MAX_BUNDLE = 48 * 1024;
    /// @notice Largest label length in bytes.
    uint256 public constant MAX_LABEL = 64;
    /// @notice Domain tag of the digest a prober signs with ML-DSA.
    bytes32 public constant ROUND_TAG = keccak256("QGUARD_ROUND_V1");
    /// @notice ETH locked per prober while it may post (see contract notes). Fixed at deploy; reasons in the README.
    uint256 public constant BOND = 0.005 ether;
    /// @notice Time between retire() and withdrawBond(): a retired prober's last rounds can still be compared meanwhile.
    uint64 public constant BOND_DELAY = 7 days;

    /// @notice Result classes. Disputes compare this value only.
    uint8 public constant RESULT_UNREACHABLE = 0;
    uint8 public constant RESULT_OLD_TLS = 1;
    uint8 public constant RESULT_CLASSICAL = 2;
    uint8 public constant RESULT_HYBRID = 3;

    // ------------------------------------------------------------------------------------------------ types

    struct Prober {
        bytes32 pkHash; // keccak256 of the current ML-DSA-44 public key
        uint64 registeredAt;
        uint64 keyVersion; // 1 for the first key, +1 per rotation
        uint32 rounds;
        bool retired;
        uint64 retiredAt;
        uint128 bond; // ETH still locked for this prober
    }

    struct Round {
        address prober;
        uint64 window;
        uint16 count;
        uint64 postedAt;
        bytes32 root;
        bytes32 pkHash; // key in force when the round was posted
        bytes32 bundleHash; // keccak256 of the calldata bundle
    }

    /// @notice One per-host observation, as hashed into a round's Merkle tree.
    struct Leaf {
        bytes32 hostHash; // keccak256(bytes(lower-case host name))
        uint8 result; // RESULT_*
        uint8 modes; // bit 0: hybrid-only handshake completed, bit 1: classical-only, bit 2: browser-like
        uint16 group; // IANA TLS group id negotiated by the browser-like handshake (0 = none/unknown)
        uint16 tlsVersion; // 0x0304 = TLS 1.3, 0x0303 = TLS 1.2, 0 = none
        bytes32 certFp; // SHA-256 of the leaf certificate (0 when no handshake completed)
        uint64 checkedAt; // unix seconds
    }

    // ------------------------------------------------------------------------------------------------ storage

    mapping(address => Prober) private _probers;
    uint256 public proberCount;
    /// @notice Which address published a given ML-DSA key (each key belongs to one prober, forever).
    mapping(bytes32 => address) public keyOwner;
    /// @notice Sum of all bonds still locked. Equals the contract's ETH balance unless someone force-sends ETH.
    uint256 public totalBonded;
    uint256 private _lock = 1;

    Round[] private _rounds; // round id = index + 1
    mapping(address => mapping(uint64 => uint256)) public roundOf; // prober => window => round id (0 = none)

    mapping(bytes32 => bool) public disputeRecorded; // keccak(low id, high id, hostHash)
    uint256 public disputeCount;
    mapping(bytes32 => mapping(uint64 => uint32)) public disputesFor; // hostHash => window => disputes

    // ------------------------------------------------------------------------------------------------ events

    event ProberRegistered(address indexed prober, bytes32 indexed pkHash, uint64 keyVersion, string label, bytes publicKey);
    event ProberRetired(address indexed prober, uint64 bondFreeAt);
    event BondWithdrawn(address indexed prober, uint256 amount);
    event RoundPosted(
        uint256 indexed roundId,
        address indexed prober,
        uint64 indexed window,
        bytes32 root,
        uint16 count,
        bytes32 pkHash,
        bytes32 bundleHash
    );
    event RoundDisputed(
        uint256 indexed roundA,
        uint256 indexed roundB,
        bytes32 indexed hostHash,
        uint64 window,
        uint8 resultA,
        uint8 resultB,
        address reporter
    );

    // ------------------------------------------------------------------------------------------------ errors

    error BadKeyLength();
    error LabelTooLong();
    error AlreadyRegistered();
    error NotProber();
    error Retired();
    error SameKey();
    error WrongWindow();
    error RoundExists();
    error BadCount();
    error EmptyRoot();
    error BundleTooLarge();
    error EmptyBundle();
    error UnknownRound();
    error SameProber();
    error DifferentWindow();
    error DifferentHost();
    error SameResult();
    error BadProof();
    error AlreadyDisputed();
    error BadBond();
    error KeyTaken();
    error NotRetired();
    error BondLocked();
    error NoBond();
    error Reentrancy();
    error TransferFailed();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    // ------------------------------------------------------------------------------------------------ probers

    /// @notice Publish an ML-DSA-44 public key and become a prober, locking exactly BOND. The key itself is emitted, so
    /// anyone can fetch it. Each key can be published once: only its first publisher may post rounds under it.
    /// @dev Copying someone's key before they publish it costs the copier a locked bond and gains nothing: the signed round
    /// digest includes the prober address, and the real owner simply publishes a new key.
    function registerProber(bytes calldata publicKey, string calldata label) external payable {
        if (msg.value != BOND) revert BadBond();
        if (publicKey.length != PK_LENGTH) revert BadKeyLength();
        if (bytes(label).length > MAX_LABEL) revert LabelTooLong();
        Prober storage p = _probers[msg.sender];
        if (p.keyVersion != 0) revert AlreadyRegistered();
        bytes32 pkHash = keccak256(publicKey);
        if (keyOwner[pkHash] != address(0)) revert KeyTaken();
        keyOwner[pkHash] = msg.sender;
        p.pkHash = pkHash;
        p.registeredAt = uint64(block.timestamp);
        p.keyVersion = 1;
        p.bond = uint128(BOND);
        unchecked {
            proberCount += 1;
            totalBonded += BOND;
        }
        emit ProberRegistered(msg.sender, pkHash, 1, label, publicKey);
    }

    /// @notice Replace the prober's key. Rounds already posted keep the key that was in force when they were posted.
    function rotateKey(bytes calldata publicKey, string calldata label) external {
        if (publicKey.length != PK_LENGTH) revert BadKeyLength();
        if (bytes(label).length > MAX_LABEL) revert LabelTooLong();
        Prober storage p = _probers[msg.sender];
        if (p.keyVersion == 0) revert NotProber();
        if (p.retired) revert Retired();
        bytes32 pkHash = keccak256(publicKey);
        if (pkHash == p.pkHash) revert SameKey();
        if (keyOwner[pkHash] != address(0)) revert KeyTaken();
        keyOwner[pkHash] = msg.sender;
        p.pkHash = pkHash;
        uint64 v = p.keyVersion + 1;
        p.keyVersion = v;
        emit ProberRegistered(msg.sender, pkHash, v, label, publicKey);
    }

    /// @notice Stop posting for good. Past rounds stay readable and disputable.
    function retire() external {
        Prober storage p = _probers[msg.sender];
        if (p.keyVersion == 0) revert NotProber();
        if (p.retired) revert Retired();
        p.retired = true;
        p.retiredAt = uint64(block.timestamp);
        emit ProberRetired(msg.sender, uint64(block.timestamp) + BOND_DELAY);
    }

    /// @notice Return the bond to the prober that locked it, BOND_DELAY after retire(). It can only go to that address.
    function withdrawBond() external nonReentrant {
        Prober storage p = _probers[msg.sender];
        if (!p.retired) revert NotRetired();
        if (block.timestamp < uint256(p.retiredAt) + BOND_DELAY) revert BondLocked();
        uint256 amount = p.bond;
        if (amount == 0) revert NoBond();
        p.bond = 0;
        totalBonded -= amount;
        emit BondWithdrawn(msg.sender, amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ------------------------------------------------------------------------------------------------ rounds

    /// @notice Anchor one round for `window`, which must be the current window or, during GRACE, the previous one.
    /// @param window   block-time day index: timestamp / WINDOW
    /// @param root     Merkle root of the round's leaves (sorted-pair keccak256, leaves double-hashed; see leafHash)
    /// @param count    number of leaves
    /// @param bundle   the full results + ML-DSA signature (deflate-compressed JSON); kept only as calldata, hash stored
    function postRound(uint64 window, bytes32 root, uint16 count, bytes calldata bundle) external returns (uint256 id) {
        Prober storage p = _probers[msg.sender];
        if (p.keyVersion == 0) revert NotProber();
        if (p.retired) revert Retired();
        uint64 nowWindow = uint64(block.timestamp) / WINDOW;
        if (window != nowWindow) {
            // Late round for the previous window, inside the grace period only.
            if (nowWindow == 0 || window != nowWindow - 1 || uint64(block.timestamp) % WINDOW >= GRACE) revert WrongWindow();
        }
        if (roundOf[msg.sender][window] != 0) revert RoundExists();
        if (count == 0 || count > MAX_COUNT) revert BadCount();
        if (root == bytes32(0)) revert EmptyRoot();
        if (bundle.length == 0) revert EmptyBundle();
        if (bundle.length > MAX_BUNDLE) revert BundleTooLarge();

        bytes32 bundleHash = keccak256(bundle);
        _rounds.push(
            Round({
                prober: msg.sender,
                window: window,
                count: count,
                postedAt: uint64(block.timestamp),
                root: root,
                pkHash: p.pkHash,
                bundleHash: bundleHash
            })
        );
        id = _rounds.length;
        roundOf[msg.sender][window] = id;
        unchecked {
            p.rounds += 1;
        }
        emit RoundPosted(id, msg.sender, window, root, count, p.pkHash, bundleHash);
    }

    // ------------------------------------------------------------------------------------------------ disputes

    /// @notice Record that two probers anchored different results for the same host in the same window.
    /// Anyone may call; both leaves must be proven against the anchored roots, so a dispute cannot be invented.
    function challengeRound(
        uint256 roundA,
        Leaf calldata a,
        bytes32[] calldata proofA,
        uint256 roundB,
        Leaf calldata b,
        bytes32[] calldata proofB
    ) external {
        Round storage ra = _round(roundA);
        Round storage rb = _round(roundB);
        if (ra.prober == rb.prober) revert SameProber();
        if (ra.window != rb.window) revert DifferentWindow();
        if (a.hostHash != b.hostHash) revert DifferentHost();
        if (a.result == b.result) revert SameResult();
        if (!verify(proofA, ra.root, leafHash(ra.window, a))) revert BadProof();
        if (!verify(proofB, rb.root, leafHash(rb.window, b))) revert BadProof();

        (uint256 lo, uint256 hi) = roundA < roundB ? (roundA, roundB) : (roundB, roundA);
        bytes32 key = keccak256(abi.encode(lo, hi, a.hostHash));
        if (disputeRecorded[key]) revert AlreadyDisputed();
        disputeRecorded[key] = true;
        unchecked {
            disputeCount += 1;
            disputesFor[a.hostHash][ra.window] += 1;
        }
        emit RoundDisputed(roundA, roundB, a.hostHash, ra.window, a.result, b.result, msg.sender);
    }

    // ------------------------------------------------------------------------------------------------ views

    function prober(address who) external view returns (Prober memory) {
        return _probers[who];
    }

    function roundCount() external view returns (uint256) {
        return _rounds.length;
    }

    function round(uint256 id) external view returns (Round memory) {
        return _round(id);
    }

    /// @notice The 32-byte digest a prober signs with ML-DSA-44 for one round.
    function roundDigest(address who, uint64 window, bytes32 root, uint16 count) public view returns (bytes32) {
        return keccak256(abi.encode(ROUND_TAG, block.chainid, address(this), who, window, root, count));
    }

    /// @notice Merkle leaf for one observation inside `window` (double keccak256 against second-preimage tricks).
    function leafHash(uint64 window, Leaf calldata l) public pure returns (bytes32) {
        return keccak256(
            bytes.concat(
                keccak256(abi.encode(window, l.hostHash, l.result, l.modes, l.group, l.tlsVersion, l.certFp, l.checkedAt))
            )
        );
    }

    /// @notice Check a Merkle proof with sorted-pair hashing.
    function verify(bytes32[] calldata proof, bytes32 root, bytes32 leaf) public pure returns (bool) {
        bytes32 h = leaf;
        uint256 n = proof.length;
        for (uint256 i; i < n; ++i) {
            bytes32 s = proof[i];
            h = h < s ? keccak256(abi.encode(h, s)) : keccak256(abi.encode(s, h));
        }
        return h == root;
    }

    /// @notice Is `leaf` (for `window`) part of round `id`?
    function proveLeaf(uint256 id, Leaf calldata l, bytes32[] calldata proof) external view returns (bool) {
        Round storage r = _round(id);
        return verify(proof, r.root, leafHash(r.window, l));
    }

    function _round(uint256 id) private view returns (Round storage) {
        if (id == 0 || id > _rounds.length) revert UnknownRound();
        return _rounds[id - 1];
    }
}
