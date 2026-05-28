# AutoChain Final Demo Checklist - Stakeholder Pages

## Demo roles

```text
Admin / deployer = deploys contracts, links contracts, grants/revokes roles
Authority = registers vehicles and adds official inspection/mileage records
Mechanic = adds service and mileage records
Insurer = adds accident/insurance records
Seller = current owner who requests or cancels transfer
Buyer = reviews history, accepts transfer, or rejects transfer
Viewer = any wallet that reads public data
```

## Before the demo

1. Deploy `VehicleToken`.
2. Deploy `HistoryControl(vehicleTokenAddress)`.
3. Deploy `OwnershipTransfer(vehicleTokenAddress)`.
4. Open the frontend.
5. Paste all three contract addresses and save them.
6. On the **Admin Setup** page, click **Set HistoryControl + OwnershipTransfer**.
7. Grant roles:
   - Grant vehicle authority to the authority wallet.
   - Grant history authority to the authority wallet.
   - Grant mechanic to the mechanic wallet.
   - Grant insurer to the insurer wallet.

## Live demo flow

### 1. Admin Setup page

Show the contract addresses and role management.

Say:

> The admin links the three contracts and assigns stakeholder roles. These permissions are enforced on-chain, not only in the frontend.

### 2. Authority page

Register a vehicle using the authority wallet.

Example:

```text
VIN: JTDBR32E720032879
Registration: QLD-123
Initial owner: seller wallet address
```

Then add an inspection record.

Say:

> The authority creates the vehicle token and can add official records such as roadworthy inspections.

### 3. Mechanic page

Switch to the mechanic wallet and add:

- service record
- mileage record

Say:

> The mechanic account can add service and mileage records because it was granted the mechanic role.

### 4. Insurer page

Switch to the insurer wallet and add an incident/claim record.

Say:

> The insurer can add insurance or accident records, but other accounts cannot call this function.

### 5. Viewer page

Show:

- vehicle details
- current owner
- vehicle records
- ownership history

Say:

> Read-only checks let users verify the car history without changing blockchain state.

### 6. Seller page

Switch to the seller wallet and request transfer to the buyer.

Use price `0` for the easiest demo.

Say:

> Only the current owner can request transfer. The seller is checked against the current owner stored in VehicleToken.

### 7. Buyer page

Switch to the buyer wallet and accept the transfer.

Say:

> Only the buyer named in the transfer request can accept. When accepted, OwnershipTransfer calls VehicleToken to update the current owner.

### 8. Viewer page again

Show current owner and ownership history.

Expected result:

```text
Current owner = buyer wallet
Ownership history = initial seller owner + seller-to-buyer transfer
```

## Optional rejection/cancellation paths

### Buyer rejects transfer

1. Seller creates another pending request.
2. Buyer opens the Buyer page.
3. Buyer clicks **Buyer reject transfer**.
4. View the transfer request.

Expected result: status is `Rejected` and ownership does not change.

### Seller cancels transfer

1. Seller creates another pending request.
2. Seller opens the Seller page.
3. Seller clicks **Seller cancel request**.
4. View the transfer request.

Expected result: status is `Cancelled` and ownership does not change.

## Permission proof

To prove access control:

1. On Admin Setup, revoke the mechanic role from the mechanic wallet.
2. Switch to the Mechanic page.
3. Try to add a service record.
4. The transaction should fail.

Say:

> This shows the permission check is enforced by the smart contract. Even if the user can open the page, the on-chain function rejects unauthorised wallets.

## Key code explanation

- `msg.sender` identifies the wallet calling the function.
- Role mappings like `mechanics[address]` and `insurers[address]` control write permissions.
- `VehicleToken.currentOwner(tokenId)` checks the seller.
- `getTransferRequest(requestId)` checks the correct buyer or seller for accept, reject, and cancel actions.
- `VehicleToken.transferVehicle(...)` can only be called by the approved `OwnershipTransfer` contract.
