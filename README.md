# AutoChain Run Instructions

## Contribution note

This project was completed as a 50/50 contribution between both group members Fan-Bo Kong (n11968991) and Chen-Hsiang Lien (n11967480).

The project development progress was completed locally first. The completed project files were uploaded to GitHub after development was finished.

## Requirements

1. Google Chrome
2. MetaMask wallet
3. Sepolia test ETH
4. Remix IDE
5. Python installed for running the local frontend server

## 1. Open the project

1. Download or clone the project from GitHub.
2. Open the project folder.
3. The main files are:

```text
contracts/AutoChain.sol
frontend/index.html
frontend/app.js
frontend/style.css
```

## 2. Deploy the smart contracts in Remix

1. Open Remix IDE.
2. Create a new file called AutoChain.sol.
3. Copy the code from contracts/AutoChain.sol into Remix.
4. Compile the contract using Solidity 0.8.20 or a compatible 0.8.x version.
5. In Remix, set the environment to Injected Provider - MetaMask.
6. Make sure MetaMask is connected to Sepolia.
7. Deploy VehicleToken first.
8. Copy the deployed VehicleToken contract address.
9. Deploy HistoryControl and paste the VehicleToken address into the constructor.
10. Copy the deployed HistoryControl contract address.
11. Deploy OwnershipTransfer and paste the VehicleToken address into the constructor.
12. Copy the deployed OwnershipTransfer contract address.

## 3. Link the contracts

Use the admin or deployer account.

In the deployed VehicleToken contract, call:

```text
setHistoryContract(historyControlAddress)
setTransferContract(ownershipTransferAddress)
```

Use the deployed HistoryControl address for historyControlAddress.
Use the deployed OwnershipTransfer address for ownershipTransferAddress.

## 4. Run the frontend

Open a terminal in the project folder and run:

```text
cd frontend
python -m http.server 5500
```

If python does not work on Windows, use:

```text
py -m http.server 5500
```

Open this address in Chrome:

```text
http://localhost:5500
```

## 5. Connect the frontend

1. Click Connect MetaMask.
2. Paste the deployed VehicleToken address.
3. Paste the deployed HistoryControl address.
4. Paste the deployed OwnershipTransfer address.
5. Click Save contract addresses.

## 6. Recommended demo accounts

```text
Account 1 = Admin or deployer
Account 2 = Authority
Account 3 = Mechanic
Account 4 = Insurer
Account 5 = Seller or current owner
Account 6 = Buyer
```

Each account that sends transactions needs Sepolia test ETH.

## 7. Set up roles

Use the Admin Setup page with the admin or deployer account.

1. Grant vehicle authority to the authority account.
2. Grant history authority to the authority account.
3. Grant mechanic role to the mechanic account.
4. Grant insurer role to the insurer account.

Roles can also be revoked from the Admin Setup page.

## 8. Basic demo flow

1. Authority registers a vehicle and sets the seller as the initial owner.
2. Mechanic adds a service record.
3. Mechanic or authority adds a mileage record.
4. Insurer adds an incident or insurance claim record.
5. Authority adds an inspection record.
6. Viewer checks the vehicle details and history.
7. Seller requests ownership transfer to the buyer.
8. Buyer accepts or rejects the transfer.
9. Seller can cancel a pending transfer request.
10. Viewer checks the current owner and ownership history.

## 9. Important notes

1. Use the correct MetaMask account for each stakeholder page.
2. Only the seller can request or cancel a transfer.
3. Only the buyer can accept or reject a transfer.
4. Only authorised mechanics can add service records.
5. Only authorised insurers can add incident records.
6. Only authorities can register vehicles and add inspection records.
7. Read-only view functions do not cost gas.
8. Write functions require Sepolia test ETH for gas.
