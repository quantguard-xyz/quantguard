// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {QguardLedger} from "../src/QguardLedger.sol";

contract Handler is Test {
    QguardLedger public ledger;
    address[] public actors;
    uint256 public posted;
    uint256 public registered;

    constructor(QguardLedger l) {
        ledger = l;
        for (uint256 i; i < 4; ++i) {
            actors.push(address(uint160(0x1000 + i)));
            vm.deal(actors[i], 10 ether);
        }
    }

    function _pk(uint256 seed) internal pure returns (bytes memory k) {
        k = new bytes(1312);
        k[0] = bytes1(uint8(seed));
        k[1311] = bytes1(uint8(seed >> 8));
    }

    function register(uint256 a, uint256 seed) external {
        address who = actors[a % actors.length];
        vm.prank(who);
        try ledger.registerProber{value: 0.005 ether}(_pk(seed), "h") {
            registered++;
        } catch {}
    }

    function postRound(uint256 a, bytes32 root, uint16 count) external {
        address who = actors[a % actors.length];
        uint64 w = uint64(block.timestamp / 1 days);
        vm.prank(who);
        try ledger.postRound(w, root, count, hex"01") {
            posted++;
        } catch {}
    }

    function warp(uint32 dt) external {
        vm.warp(block.timestamp + (dt % 2 days));
    }

    function retire(uint256 a) external {
        vm.prank(actors[a % actors.length]);
        try ledger.retire() {} catch {}
    }

    function withdraw(uint256 a) external {
        vm.prank(actors[a % actors.length]);
        try ledger.withdrawBond() {} catch {}
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }
}

contract QguardInvariantTest is Test {
    QguardLedger ledger;
    Handler h;

    function setUp() public {
        vm.warp(20432 days);
        ledger = new QguardLedger();
        h = new Handler(ledger);
        targetContract(address(h));
    }

    /// Every accepted round is stored once, and the per-prober counters add up to the total.
    function invariant_roundsAddUp() public view {
        assertEq(ledger.roundCount(), h.posted());
        uint256 sum;
        for (uint256 i; i < h.actorCount(); ++i) sum += ledger.prober(h.actors(i)).rounds;
        assertEq(sum, ledger.roundCount());
        assertEq(ledger.proberCount(), h.registered());
    }

    /// roundOf points back at a round of that prober for that window; no round was posted by an unregistered address.
    function invariant_roundIndexConsistent() public view {
        uint256 n = ledger.roundCount();
        for (uint256 id = 1; id <= n; ++id) {
            QguardLedger.Round memory r = ledger.round(id);
            assertEq(ledger.roundOf(r.prober, r.window), id);
            assertTrue(ledger.prober(r.prober).keyVersion > 0);
            assertTrue(r.count > 0 && r.root != bytes32(0));
        }
    }

    /// The ETH held is exactly the bonds still locked, and each prober's bond is either the full bond or zero.
    function invariant_bondsAddUp() public view {
        uint256 sum;
        for (uint256 i; i < h.actorCount(); ++i) {
            uint256 b = ledger.prober(h.actors(i)).bond;
            assertTrue(b == 0 || b == 0.005 ether);
            sum += b;
        }
        assertEq(sum, ledger.totalBonded());
        assertEq(address(ledger).balance, ledger.totalBonded());
    }
}
