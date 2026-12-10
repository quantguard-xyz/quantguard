// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test, console2} from "forge-std/Test.sol";
import {QguardLedger} from "../src/QguardLedger.sol";

/// Runs against a fork of Robinhood Chain mainnet (chain id 4663):
///   QGUARD_FORK_URL=http://127.0.0.1:49621 forge test --match-contract QguardFork -vv
/// (scripts/rpc-relay.mjs forwards to the official RPC). Skipped when QGUARD_FORK_URL is not set.
contract QguardForkTest is Test {
    function test_fork_deployRegisterPostDispute() public {
        string memory url = vm.envOr("QGUARD_FORK_URL", string(""));
        if (bytes(url).length == 0) {
            vm.skip(true);
            return;
        }
        vm.createSelectFork(url);
        assertEq(block.chainid, 4663, "not Robinhood Chain");
        string memory json = vm.readFile("test/fixtures/round40.json");
        bytes memory bundle = vm.parseJsonBytes(json, ".bundle");
        bytes memory pk = vm.parseJsonBytes(json, ".pk");
        bytes32 root = vm.parseJsonBytes32(json, ".root");
        uint16 count = uint16(vm.parseJsonUint(json, ".count"));

        address team = makeAddr("team-prober");
        address second = makeAddr("second-prober");
        vm.deal(team, 1 ether);
        vm.deal(second, 1 ether);
        uint256 g = gasleft();
        QguardLedger ledger = new QguardLedger();
        console2.log("deploy (execution gas, fork)", g - gasleft());
        assertGt(address(ledger).code.length, 0);

        vm.prank(team);
        g = gasleft();
        ledger.registerProber{value: 0.005 ether}(pk, "team prober 1");
        console2.log("registerProber (execution gas, fork)", g - gasleft());

        uint64 w = uint64(block.timestamp / 1 days);
        vm.prank(team);
        g = gasleft();
        uint256 id = ledger.postRound(w, root, count, bundle);
        console2.log("postRound 40 results (execution gas, fork)", g - gasleft());
        console2.log("bundle bytes", bundle.length);
        assertEq(ledger.round(id).bundleHash, keccak256(bundle));

        // a second prober and a real dispute on chain state
        vm.prank(second);
        ledger.registerProber{value: 0.005 ether}(_otherKey(pk, 2), "second prober");
        QguardLedger.Leaf memory a = _leaf("rpc.example-chain.org", 3, 7, 0x11ec);
        QguardLedger.Leaf memory b = _leaf("rpc.example-chain.org", 2, 6, 29);
        QguardLedger.Leaf memory c = _leaf("other.example-chain.org", 3, 7, 0x11ec);
        bytes32 hb = ledger.leafHash(w, b);
        bytes32 hc = ledger.leafHash(w, c);
        (bytes32 lo, bytes32 hi) = hb < hc ? (hb, hc) : (hc, hb);
        vm.prank(second);
        uint256 id2 = ledger.postRound(w, keccak256(abi.encode(lo, hi)), 2, hex"01aa");
        address third = makeAddr("third-prober");
        vm.deal(third, 1 ether);
        vm.prank(third);
        ledger.registerProber{value: 0.005 ether}(_otherKey(pk, 3), "third prober");
        bytes32 ha = ledger.leafHash(w, a);
        vm.prank(third);
        uint256 id3 = ledger.postRound(w, ha, 1, hex"01bb");
        bytes32[] memory pb = new bytes32[](1);
        pb[0] = hc;
        g = gasleft();
        ledger.challengeRound(id3, a, new bytes32[](0), id2, b, pb);
        console2.log("challengeRound (execution gas, fork)", g - gasleft());
        assertEq(ledger.disputeCount(), 1);
    }

    function _leaf(string memory host, uint8 result, uint8 modes, uint16 group) internal view returns (QguardLedger.Leaf memory l) {
        l.hostHash = keccak256(bytes(host));
        l.result = result;
        l.modes = modes;
        l.group = group;
        l.tlsVersion = 0x0304;
        l.checkedAt = uint64(block.timestamp);
    }

    function _otherKey(bytes memory k, uint8 n) internal pure returns (bytes memory o) {
        o = bytes.concat(k);
        o[0] = bytes1(uint8(o[0]) ^ n);
    }
}
