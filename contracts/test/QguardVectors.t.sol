// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QguardBase} from "./QguardBase.sol";
import {QguardLedger} from "../src/QguardLedger.sol";

/// Cross-implementation check: leaves, root, proofs and the round digest written by the TypeScript code
/// (npm run fixtures → test/fixtures/vectors.json) must equal what the contract computes.
contract QguardVectorsTest is QguardBase {
    string internal json;

    function setUp() public override {
        super.setUp();
        json = vm.readFile("test/fixtures/vectors.json");
    }

    function _leaf(uint256 i) internal view returns (QguardLedger.Leaf memory l) {
        string memory p = string.concat(".solLeaves[", vm.toString(i), "]");
        l.hostHash = vm.parseJsonBytes32(json, string.concat(p, ".hostHash"));
        l.result = uint8(vm.parseJsonUint(json, string.concat(p, ".result")));
        l.modes = uint8(vm.parseJsonUint(json, string.concat(p, ".modes")));
        l.group = uint16(vm.parseJsonUint(json, string.concat(p, ".group")));
        l.tlsVersion = uint16(vm.parseJsonUint(json, string.concat(p, ".tlsVersion")));
        l.certFp = vm.parseJsonBytes32(json, string.concat(p, ".certFp"));
        l.checkedAt = uint64(vm.parseJsonUint(json, string.concat(p, ".checkedAt")));
    }

    function test_vectorsMatchTypeScript() public view {
        uint64 window = uint64(vm.parseJsonUint(json, ".window"));
        bytes32[] memory leaves = vm.parseJsonBytes32Array(json, ".leaves");
        bytes32 root = vm.parseJsonBytes32(json, ".root");
        assertEq(leaves.length, 5);
        for (uint256 i; i < leaves.length; ++i) {
            QguardLedger.Leaf memory l = _leaf(i);
            assertEq(ledger.leafHash(window, l), leaves[i], "leaf");
            bytes32[] memory proof = vm.parseJsonBytes32Array(json, string.concat(".proofs[", vm.toString(i), "]"));
            assertTrue(ledger.verify(proof, root, leaves[i]), "proof");
        }
        assertEq(rootOf(leaves), root, "root");
        assertEq(keccak256(bytes("rpc.vector-one.org")), _leaf(0).hostHash, "host hash");
    }

    function test_digestMatchesTypeScript() public {
        address ledgerAddr = vm.parseJsonAddress(json, ".digest.ledger");
        address proberAddr = vm.parseJsonAddress(json, ".digest.prober");
        vm.chainId(vm.parseJsonUint(json, ".digest.chainId"));
        QguardLedger at = new QguardLedger();
        vm.etch(ledgerAddr, address(at).code);
        bytes32 d = QguardLedger(ledgerAddr).roundDigest(
            proberAddr,
            uint64(vm.parseJsonUint(json, ".digest.window")),
            vm.parseJsonBytes32(json, ".digest.root"),
            uint16(vm.parseJsonUint(json, ".digest.count"))
        );
        assertEq(d, vm.parseJsonBytes32(json, ".digest.value"));
    }
}
