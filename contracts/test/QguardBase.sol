// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {QguardLedger} from "../src/QguardLedger.sol";

abstract contract QguardBase is Test {
    QguardLedger internal ledger;
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    // A fixed day: 2025-12-10 00:00 UTC + 2 h.
    uint64 internal constant DAY = 20432;

    function setUp() public virtual {
        vm.warp(uint256(DAY) * 1 days + 2 hours);
        ledger = new QguardLedger();
        vm.deal(alice, 1 ether);
        vm.deal(bob, 1 ether);
        vm.deal(carol, 1 ether);
    }

    function pk(uint256 seed) internal pure returns (bytes memory k) {
        k = new bytes(1312);
        for (uint256 i; i < 1312; i += 32) {
            bytes32 w = keccak256(abi.encode(seed, i));
            for (uint256 j; j < 32 && i + j < 1312; ++j) k[i + j] = w[j];
        }
    }

    function register(address who, uint256 seed) internal {
        vm.prank(who);
        ledger.registerProber{value: 0.005 ether}(pk(seed), "test prober");
    }

    function leaf(string memory host, uint8 result) internal pure returns (QguardLedger.Leaf memory l) {
        l.hostHash = keccak256(bytes(host));
        l.result = result;
        l.modes = result == 3 ? 7 : result == 2 ? 6 : result == 1 ? 4 : 0;
        l.group = result == 3 ? 0x11ec : result == 0 ? 0 : 29;
        l.tlsVersion = result >= 2 ? 0x0304 : result == 1 ? 0x0303 : 0;
        l.certFp = result == 0 ? bytes32(0) : keccak256(bytes(host));
        l.checkedAt = uint64(uint256(DAY) * 1 days + 1 hours);
    }

    /// Sorted-pair tree with odd carry, same as src/lib/qg/merkle.ts.
    function rootOf(bytes32[] memory ls) internal pure returns (bytes32) {
        uint256 n = ls.length;
        bytes32[] memory cur = ls;
        while (n > 1) {
            uint256 m = (n + 1) / 2;
            bytes32[] memory next = new bytes32[](m);
            for (uint256 i; i < n; i += 2) {
                if (i + 1 < n) {
                    (bytes32 a, bytes32 b) = cur[i] < cur[i + 1] ? (cur[i], cur[i + 1]) : (cur[i + 1], cur[i]);
                    next[i / 2] = keccak256(abi.encode(a, b));
                } else {
                    next[i / 2] = cur[i];
                }
            }
            cur = next;
            n = m;
        }
        return cur[0];
    }

    function proofOf(bytes32[] memory ls, uint256 index) internal pure returns (bytes32[] memory proof) {
        bytes32[] memory tmp = new bytes32[](64);
        uint256 depth;
        uint256 n = ls.length;
        bytes32[] memory cur = ls;
        uint256 i = index;
        while (n > 1) {
            uint256 sib = i % 2 == 0 ? i + 1 : i - 1;
            if (sib < n) tmp[depth++] = cur[sib];
            uint256 m = (n + 1) / 2;
            bytes32[] memory next = new bytes32[](m);
            for (uint256 k; k < n; k += 2) {
                if (k + 1 < n) {
                    (bytes32 a, bytes32 b) = cur[k] < cur[k + 1] ? (cur[k], cur[k + 1]) : (cur[k + 1], cur[k]);
                    next[k / 2] = keccak256(abi.encode(a, b));
                } else {
                    next[k / 2] = cur[k];
                }
            }
            cur = next;
            n = m;
            i /= 2;
        }
        proof = new bytes32[](depth);
        for (uint256 k; k < depth; ++k) proof[k] = tmp[k];
    }

    /// A round of `ls` posted by `who` for the current day; returns the round id.
    function post(address who, QguardLedger.Leaf[] memory ls) internal returns (uint256 id, bytes32[] memory hashes) {
        hashes = new bytes32[](ls.length);
        for (uint256 i; i < ls.length; ++i) hashes[i] = ledger.leafHash(DAY, ls[i]);
        vm.prank(who);
        id = ledger.postRound(DAY, rootOf(hashes), uint16(ls.length), hex"01aabbcc");
    }
}
