// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {OFT} from "@layerzerolabs/oft-evm/contracts/OFT.sol";

/**
 * @title Omnichain ERC20 token with the name 'CoinDepo'
 * @author PixelPlex.inc
 */
contract CoinDepoToken is OFT {
    /**
     * @notice Initializes the contract with the specified parameters.
     * @dev
     * - Calls the OFT and Ownable constructors, passing the appropriate parameters.
     * - Premint the specified amount of tokens to the owner.
     * @param name_ The name of the token.
     * @param symbol_ The symbol of the token.
     * @param lzEndpoint_ The address of the LayerZero endpoint for the network on which the contract is being deployed.
     * @param owner_ The address of the contract owner.
     * @param premintAmount_ Amount of tokens for the pre-mint.
     */
    constructor(
        string memory name_,
        string memory symbol_,
        address lzEndpoint_,
        address owner_,
        uint256 premintAmount_
    ) OFT(name_, symbol_, lzEndpoint_, owner_) Ownable(owner_) {
        _mint(owner_, premintAmount_);
    }

    /**
     * @notice Burns a specific amount of tokens from the caller's address.
     *
     * Requirements:
     * - Only the contract owner can call this function.
     *
     * See {ERC20-_burn}.
     */
    function burn(uint256 value) external onlyOwner {
        _burn(msg.sender, value);
    }
}
