// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QguardBase} from "./QguardBase.sol";
import {QguardLedger} from "../src/QguardLedger.sol";

contract QguardLedgerTest is QguardBase {
    // ------------------------------------------------------------------ registry

    function test_registerStoresKeyHashAndEmitsKey() public {
        bytes memory k = pk(1);
        vm.expectEmit(true, true, false, true);
        emit QguardLedger.ProberRegistered(alice, keccak256(k), 1, "team prober A", k);
        vm.prank(alice);
        ledger.registerProber{value: 0.005 ether}(k, "team prober A");
        QguardLedger.Prober memory p = ledger.prober(alice);
        assertEq(p.pkHash, keccak256(k));
        assertEq(p.keyVersion, 1);
        assertEq(ledger.proberCount(), 1);
    }

    function test_registerRejectsWrongKeyLength() public {
        vm.prank(alice);
        vm.expectRevert(QguardLedger.BadKeyLength.selector);
        ledger.registerProber{value: 0.005 ether}(new bytes(1311), "");
        vm.prank(alice);
        vm.expectRevert(QguardLedger.BadKeyLength.selector);
        ledger.registerProber{value: 0.005 ether}(new bytes(1313), "");
    }

    function test_registerTwiceReverts() public {
        register(alice, 1);
        vm.prank(alice);
        vm.expectRevert(QguardLedger.AlreadyRegistered.selector);
        ledger.registerProber{value: 0.005 ether}(pk(2), "");
    }

    function test_labelTooLong() public {
        vm.prank(alice);
        vm.expectRevert(QguardLedger.LabelTooLong.selector);
        ledger.registerProber{value: 0.005 ether}(pk(1), string(new bytes(65)));
    }

    function test_keyBelongsToItsFirstPublisher() public {
        register(alice, 1);
        assertEq(ledger.keyOwner(keccak256(pk(1))), alice);
        // Bob cannot publish Alice's key, at registration or by rotation.
        vm.prank(bob);
        vm.expectRevert(QguardLedger.KeyTaken.selector);
        ledger.registerProber{value: 0.005 ether}(pk(1), "copy");
        register(bob, 2);
        vm.prank(bob);
        vm.expectRevert(QguardLedger.KeyTaken.selector);
        ledger.rotateKey(pk(1), "copy");
        // The signed digest binds the prober address as well.
        assertTrue(ledger.roundDigest(alice, DAY, bytes32(uint256(1)), 1) != ledger.roundDigest(bob, DAY, bytes32(uint256(1)), 1));
    }

    function test_bondMustBeExact() public {
        vm.startPrank(alice);
        vm.expectRevert(QguardLedger.BadBond.selector);
        ledger.registerProber{value: 0}(pk(1), "");
        vm.expectRevert(QguardLedger.BadBond.selector);
        ledger.registerProber{value: 0.005 ether - 1}(pk(1), "");
        vm.expectRevert(QguardLedger.BadBond.selector);
        ledger.registerProber{value: 0.01 ether}(pk(1), "");
        vm.stopPrank();
        register(alice, 1);
        assertEq(address(ledger).balance, 0.005 ether);
        assertEq(ledger.totalBonded(), 0.005 ether);
        assertEq(ledger.prober(alice).bond, 0.005 ether);
    }

    function test_bondReturnsOnlyAfterRetireAndDelay_onlyToItsProber() public {
        register(alice, 1);
        vm.prank(alice);
        vm.expectRevert(QguardLedger.NotRetired.selector);
        ledger.withdrawBond();
        vm.prank(alice);
        ledger.retire();
        vm.warp(block.timestamp + 7 days - 1);
        vm.prank(alice);
        vm.expectRevert(QguardLedger.BondLocked.selector);
        ledger.withdrawBond();
        // nobody else can pull it
        vm.prank(bob);
        vm.expectRevert(QguardLedger.NotRetired.selector);
        ledger.withdrawBond();
        vm.warp(block.timestamp + 1);
        uint256 before = alice.balance;
        vm.prank(alice);
        ledger.withdrawBond();
        assertEq(alice.balance, before + 0.005 ether);
        assertEq(address(ledger).balance, 0);
        assertEq(ledger.totalBonded(), 0);
        vm.prank(alice);
        vm.expectRevert(QguardLedger.NoBond.selector);
        ledger.withdrawBond();
        // rounds stay readable, the key stays owned
        assertEq(ledger.keyOwner(keccak256(pk(1))), alice);
    }

    function test_reentrantWithdrawCannotDrain() public {
        Reenter r = new Reenter(ledger);
        vm.deal(address(r), 1 ether);
        register(bob, 2); // a second bond in the contract
        r.join(pk(9));
        r.quit();
        vm.warp(block.timestamp + 7 days);
        r.pull();
        assertEq(address(ledger).balance, 0.005 ether); // Bob's bond untouched
        assertEq(ledger.totalBonded(), 0.005 ether);
        assertEq(r.reentered(), true);
        assertEq(r.reentryFailed(), true);
    }

    function test_bondWithdrawToContractThatRejectsEtherReverts_bondKept() public {
        Rejecter r = new Rejecter(ledger);
        vm.deal(address(r), 1 ether);
        r.join(pk(8));
        r.quit();
        vm.warp(block.timestamp + 7 days);
        vm.expectRevert(QguardLedger.TransferFailed.selector);
        r.pull();
        assertEq(ledger.prober(address(r)).bond, 0.005 ether);
    }

    function test_rotateKeyKeepsOldRoundsKey() public {
        register(alice, 1);
        QguardLedger.Leaf[] memory ls = new QguardLedger.Leaf[](1);
        ls[0] = leaf("a.org", 3);
        (uint256 id,) = post(alice, ls);
        vm.prank(alice);
        ledger.rotateKey(pk(2), "rotated");
        assertEq(ledger.round(id).pkHash, keccak256(pk(1)));
        assertEq(ledger.prober(alice).pkHash, keccak256(pk(2)));
        assertEq(ledger.prober(alice).keyVersion, 2);
        vm.prank(alice);
        vm.expectRevert(QguardLedger.SameKey.selector);
        ledger.rotateKey(pk(2), "");
    }

    function test_rotateAndRetireNeedRegistration() public {
        vm.prank(bob);
        vm.expectRevert(QguardLedger.NotProber.selector);
        ledger.rotateKey(pk(1), "");
        vm.prank(bob);
        vm.expectRevert(QguardLedger.NotProber.selector);
        ledger.retire();
    }

    function test_retiredProberCannotPostOrRotate() public {
        register(alice, 1);
        vm.prank(alice);
        ledger.retire();
        vm.prank(alice);
        vm.expectRevert(QguardLedger.Retired.selector);
        ledger.postRound(DAY, bytes32(uint256(1)), 1, hex"01");
        vm.prank(alice);
        vm.expectRevert(QguardLedger.Retired.selector);
        ledger.rotateKey(pk(5), "");
        vm.prank(alice);
        vm.expectRevert(QguardLedger.Retired.selector);
        ledger.retire();
    }

    // ------------------------------------------------------------------ rounds

    function test_unregisteredCannotPost() public {
        vm.prank(carol);
        vm.expectRevert(QguardLedger.NotProber.selector);
        ledger.postRound(DAY, bytes32(uint256(1)), 1, hex"01");
    }

    function test_postRoundStoresEverything() public {
        register(alice, 1);
        bytes memory bundle = hex"01deadbeef";
        vm.prank(alice);
        uint256 id = ledger.postRound(DAY, bytes32(uint256(42)), 3, bundle);
        assertEq(id, 1);
        QguardLedger.Round memory r = ledger.round(id);
        assertEq(r.prober, alice);
        assertEq(r.window, DAY);
        assertEq(r.count, 3);
        assertEq(r.root, bytes32(uint256(42)));
        assertEq(r.bundleHash, keccak256(bundle));
        assertEq(r.pkHash, keccak256(pk(1)));
        assertEq(ledger.roundOf(alice, DAY), 1);
        assertEq(ledger.prober(alice).rounds, 1);
        assertEq(ledger.roundCount(), 1);
    }

    function test_secondRoundSameWindowReverts_repeatedRoot() public {
        register(alice, 1);
        vm.prank(alice);
        ledger.postRound(DAY, bytes32(uint256(42)), 3, hex"01");
        vm.prank(alice);
        vm.expectRevert(QguardLedger.RoundExists.selector);
        ledger.postRound(DAY, bytes32(uint256(42)), 3, hex"01");
        vm.prank(alice);
        vm.expectRevert(QguardLedger.RoundExists.selector);
        ledger.postRound(DAY, bytes32(uint256(43)), 3, hex"01");
    }

    function test_nextDayIsANewRound() public {
        register(alice, 1);
        vm.prank(alice);
        ledger.postRound(DAY, bytes32(uint256(1)), 1, hex"01");
        vm.warp(block.timestamp + 1 days);
        vm.prank(alice);
        uint256 id = ledger.postRound(DAY + 1, bytes32(uint256(1)), 1, hex"01");
        assertEq(id, 2);
    }

    function test_windowRules() public {
        register(alice, 1);
        // future window
        vm.prank(alice);
        vm.expectRevert(QguardLedger.WrongWindow.selector);
        ledger.postRound(DAY + 1, bytes32(uint256(1)), 1, hex"01");
        // two days back
        vm.prank(alice);
        vm.expectRevert(QguardLedger.WrongWindow.selector);
        ledger.postRound(DAY - 2, bytes32(uint256(1)), 1, hex"01");
        // previous day after the grace period (now = DAY + 2 h)
        vm.prank(alice);
        vm.expectRevert(QguardLedger.WrongWindow.selector);
        ledger.postRound(DAY - 1, bytes32(uint256(1)), 1, hex"01");
        // previous day inside the grace period
        vm.warp(uint256(DAY) * 1 days + 59 minutes);
        vm.prank(alice);
        ledger.postRound(DAY - 1, bytes32(uint256(1)), 1, hex"01");
    }

    function test_countRootBundleLimits() public {
        register(alice, 1);
        vm.startPrank(alice);
        vm.expectRevert(QguardLedger.BadCount.selector);
        ledger.postRound(DAY, bytes32(uint256(1)), 0, hex"01");
        vm.expectRevert(QguardLedger.BadCount.selector);
        ledger.postRound(DAY, bytes32(uint256(1)), 513, hex"01");
        vm.expectRevert(QguardLedger.EmptyRoot.selector);
        ledger.postRound(DAY, bytes32(0), 1, hex"01");
        vm.expectRevert(QguardLedger.EmptyBundle.selector);
        ledger.postRound(DAY, bytes32(uint256(1)), 1, "");
        vm.expectRevert(QguardLedger.BundleTooLarge.selector);
        ledger.postRound(DAY, bytes32(uint256(1)), 1, new bytes(48 * 1024 + 1));
        ledger.postRound(DAY, bytes32(uint256(1)), 512, new bytes(48 * 1024));
        vm.stopPrank();
    }

    function test_unknownRound() public {
        vm.expectRevert(QguardLedger.UnknownRound.selector);
        ledger.round(0);
        vm.expectRevert(QguardLedger.UnknownRound.selector);
        ledger.round(1);
    }

    // ------------------------------------------------------------------ disputes

    function _twoRounds() internal returns (uint256 a, uint256 b, QguardLedger.Leaf[] memory la, QguardLedger.Leaf[] memory lb, bytes32[] memory ha, bytes32[] memory hb) {
        register(alice, 1);
        register(bob, 2);
        la = new QguardLedger.Leaf[](3);
        la[0] = leaf("rpc.one.org", 3);
        la[1] = leaf("explorer.two.org", 2);
        la[2] = leaf("bridge.three.org", 2);
        lb = new QguardLedger.Leaf[](2);
        lb[0] = leaf("explorer.two.org", 3); // Bob saw hybrid where Alice saw classical
        lb[1] = leaf("rpc.one.org", 3); // agreement
        (a, ha) = post(alice, la);
        (b, hb) = post(bob, lb);
    }

    function test_disputeRecordedWithProofs() public {
        (uint256 a, uint256 b, QguardLedger.Leaf[] memory la, QguardLedger.Leaf[] memory lb, bytes32[] memory ha, bytes32[] memory hb) = _twoRounds();
        vm.expectEmit(true, true, true, true);
        emit QguardLedger.RoundDisputed(a, b, la[1].hostHash, DAY, 2, 3, carol);
        vm.prank(carol);
        ledger.challengeRound(a, la[1], proofOf(ha, 1), b, lb[0], proofOf(hb, 0));
        assertEq(ledger.disputeCount(), 1);
        assertEq(ledger.disputesFor(la[1].hostHash, DAY), 1);
        // the same pair cannot be recorded twice, in either order
        vm.expectRevert(QguardLedger.AlreadyDisputed.selector);
        ledger.challengeRound(b, lb[0], proofOf(hb, 0), a, la[1], proofOf(ha, 1));
    }

    function test_disputeRejectsAgreementOtherHostBadProof() public {
        (uint256 a, uint256 b, QguardLedger.Leaf[] memory la, QguardLedger.Leaf[] memory lb, bytes32[] memory ha, bytes32[] memory hb) = _twoRounds();
        vm.expectRevert(QguardLedger.SameResult.selector);
        ledger.challengeRound(a, la[0], proofOf(ha, 0), b, lb[1], proofOf(hb, 1));
        vm.expectRevert(QguardLedger.DifferentHost.selector);
        ledger.challengeRound(a, la[2], proofOf(ha, 2), b, lb[0], proofOf(hb, 0));
        // forged leaf: claim Alice saw "older TLS" for explorer.two.org
        QguardLedger.Leaf memory forged = la[1];
        forged.result = 1;
        vm.expectRevert(QguardLedger.BadProof.selector);
        ledger.challengeRound(a, forged, proofOf(ha, 1), b, lb[0], proofOf(hb, 0));
        // right leaf, wrong proof
        vm.expectRevert(QguardLedger.BadProof.selector);
        ledger.challengeRound(a, la[1], proofOf(ha, 0), b, lb[0], proofOf(hb, 0));
        assertEq(ledger.disputeCount(), 0);
    }

    function test_disputeNeedsTwoProbersSameWindow() public {
        (uint256 a,, QguardLedger.Leaf[] memory la,, bytes32[] memory ha,) = _twoRounds();
        vm.expectRevert(QguardLedger.SameProber.selector);
        ledger.challengeRound(a, la[0], proofOf(ha, 0), a, la[1], proofOf(ha, 1));
        // Bob posts again the next day: different window
        vm.warp(block.timestamp + 1 days);
        QguardLedger.Leaf[] memory l2 = new QguardLedger.Leaf[](1);
        l2[0] = leaf("explorer.two.org", 3);
        l2[0].checkedAt += 1 days;
        bytes32[] memory h2 = new bytes32[](1);
        h2[0] = ledger.leafHash(DAY + 1, l2[0]);
        vm.prank(bob);
        uint256 c = ledger.postRound(DAY + 1, h2[0], 1, hex"01");
        vm.expectRevert(QguardLedger.DifferentWindow.selector);
        ledger.challengeRound(a, la[1], proofOf(ha, 1), c, l2[0], new bytes32[](0));
        vm.expectRevert(QguardLedger.UnknownRound.selector);
        ledger.challengeRound(a, la[1], proofOf(ha, 1), 99, l2[0], new bytes32[](0));
    }

    function test_leafFromOneWindowDoesNotProveInAnother() public {
        register(alice, 1);
        QguardLedger.Leaf[] memory ls = new QguardLedger.Leaf[](1);
        ls[0] = leaf("a.org", 3);
        (uint256 id,) = post(alice, ls);
        assertTrue(ledger.proveLeaf(id, ls[0], new bytes32[](0)));
        assertTrue(ledger.leafHash(DAY, ls[0]) != ledger.leafHash(DAY + 1, ls[0]));
    }

    function test_noAdminSurface() public view {
        // The ABI has no owner, admin, pause, upgrade or withdraw function: checked by selector probes.
        bytes4[6] memory sels = [bytes4(keccak256("owner()")), bytes4(keccak256("pause()")), bytes4(keccak256("upgradeTo(address)")), bytes4(keccak256("withdraw()")), bytes4(keccak256("transferOwnership(address)")), bytes4(keccak256("setAdmin(address)"))];
        for (uint256 i; i < sels.length; ++i) {
            (bool ok,) = address(ledger).staticcall(abi.encodeWithSelector(sels[i]));
            assertFalse(ok);
        }
    }

    function test_rejectsEther() public {
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        (bool ok,) = address(ledger).call{value: 1}("");
        assertFalse(ok);
    }

    // ------------------------------------------------------------------ fuzz

    function testFuzz_merkleProofsVerify(uint8 n, uint256 seed) public view {
        uint256 size = bound(n, 1, 70);
        bytes32[] memory ls = new bytes32[](size);
        for (uint256 i; i < size; ++i) ls[i] = keccak256(abi.encode(seed, i));
        bytes32 root = rootOf(ls);
        for (uint256 i; i < size; ++i) assertTrue(ledger.verify(proofOf(ls, i), root, ls[i]));
        assertFalse(ledger.verify(proofOf(ls, 0), root, keccak256(abi.encode(seed, "x"))));
    }

    function testFuzz_windowAcceptance(uint64 window, uint32 secondsIntoDay) public {
        register(alice, 1);
        uint256 now_ = uint256(DAY) * 1 days + (secondsIntoDay % 1 days);
        vm.warp(now_);
        uint64 nowW = uint64(now_ / 1 days);
        bool expected = window == nowW || (uint256(window) + 1 == uint256(nowW) && now_ % 1 days < 1 hours);
        vm.prank(alice);
        try ledger.postRound(window, bytes32(uint256(1)), 1, hex"01") {
            assertTrue(expected);
        } catch {
            assertFalse(expected);
        }
    }

    function testFuzz_leafChangeChangesHash(uint8 field, uint256 v) public view {
        QguardLedger.Leaf memory l = leaf("x.org", 2);
        bytes32 h = ledger.leafHash(DAY, l);
        uint256 f = field % 7;
        if (f == 0) l.hostHash = keccak256(abi.encode(v, "h"));
        if (f == 1) l.result = uint8(bound(v, 0, 255)) == 2 ? 3 : uint8(bound(v, 0, 255));
        if (f == 2) l.modes = uint8(bound(v, 0, 255)) == 6 ? 7 : uint8(bound(v, 0, 255));
        if (f == 3) l.group = uint16(bound(v, 0, 65535)) == 29 ? 30 : uint16(bound(v, 0, 65535));
        if (f == 4) l.tlsVersion = uint16(bound(v, 0, 65535)) == 0x0304 ? 0x0303 : uint16(bound(v, 0, 65535));
        if (f == 5) l.certFp = keccak256(abi.encode(v, "c"));
        if (f == 6) l.checkedAt = uint64(bound(v, 0, type(uint64).max)) == l.checkedAt ? l.checkedAt + 1 : uint64(bound(v, 0, type(uint64).max));
        assertTrue(ledger.leafHash(DAY, l) != h);
    }
}

contract Reenter {
    QguardLedger immutable l;
    bool public reentered;
    bool public reentryFailed;

    constructor(QguardLedger x) {
        l = x;
    }

    function join(bytes memory k) external {
        l.registerProber{value: 0.005 ether}(k, "reenter");
    }

    function quit() external {
        l.retire();
    }

    function pull() external {
        l.withdrawBond();
    }

    receive() external payable {
        if (!reentered) {
            reentered = true;
            try l.withdrawBond() {} catch {
                reentryFailed = true;
            }
        }
    }
}

contract Rejecter {
    QguardLedger immutable l;

    constructor(QguardLedger x) {
        l = x;
    }

    function join(bytes memory k) external {
        l.registerProber{value: 0.005 ether}(k, "rejecter");
    }

    function quit() external {
        l.retire();
    }

    function pull() external {
        l.withdrawBond();
    }
}
