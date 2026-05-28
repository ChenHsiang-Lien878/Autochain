// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;


contract VehicleToken {
    struct Vehicle {
        uint256 tokenId;
        bytes32 vinHash;
        string registrationNumber;
        address currentOwner;
        uint256 registeredAt;
        bool active;
    }

    struct OwnershipRecord {
        uint256 historyId;
        uint256 tokenId;
        address previousOwner;
        address newOwner;
        uint256 transferRequestId;
        uint256 timestamp;
    }

    address public admin;
    uint256 public nextTokenId = 1;
    uint256 public nextOwnershipHistoryId = 1;

    mapping(address => bool) public authorities;
    mapping(uint256 => Vehicle) private vehicles;
    mapping(bytes32 => bool) public vinRegistered;
    mapping(uint256 => OwnershipRecord[]) private ownershipHistory;

    address public historyContract;
    address public transferContract;

    event AuthorityUpdated(address indexed account, bool allowed);
    event HistoryContractUpdated(address indexed historyContract);
    event TransferContractUpdated(address indexed transferContract);
    event VehicleRegistered(
        uint256 indexed tokenId,
        bytes32 indexed vinHash,
        string registrationNumber,
        address indexed initialOwner
    );
    event VehicleOwnershipUpdated(
        uint256 indexed tokenId,
        address indexed previousOwner,
        address indexed newOwner
    );
    event OwnershipHistoryAdded(
        uint256 indexed historyId,
        uint256 indexed tokenId,
        address indexed previousOwner,
        address newOwner,
        uint256 transferRequestId,
        uint256 timestamp
    );

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin can call this");
        _;
    }

    modifier onlyAuthority() {
        require(authorities[msg.sender], "Only authority can call this");
        _;
    }

    modifier onlyTransferContract() {
        require(msg.sender == transferContract, "Only transfer contract can call this");
        _;
    }

    constructor() {
        admin = msg.sender;
        authorities[msg.sender] = true;
        emit AuthorityUpdated(msg.sender, true);
    }

    function setAuthority(address account, bool allowed) external onlyAdmin {
        require(account != address(0), "Invalid address");
        authorities[account] = allowed;
        emit AuthorityUpdated(account, allowed);
    }

    function setHistoryContract(address account) external onlyAdmin {
        require(account != address(0), "Invalid address");
        historyContract = account;
        emit HistoryContractUpdated(account);
    }

    function setTransferContract(address account) external onlyAdmin {
        require(account != address(0), "Invalid address");
        transferContract = account;
        emit TransferContractUpdated(account);
    }

    /**
     * Demo-friendly registration. The VIN is hashed inside the contract.
     * For stronger privacy, hash the VIN off-chain and call registerVehicleHash instead.
     */
    function registerVehicle(
        string calldata vin,
        string calldata registrationNumber,
        address initialOwner
    ) external onlyAuthority returns (uint256) {
        bytes32 vinHash = keccak256(abi.encodePacked(vin));
        return _registerVehicleHash(vinHash, registrationNumber, initialOwner);
    }

    function registerVehicleHash(
        bytes32 vinHash,
        string calldata registrationNumber,
        address initialOwner
    ) external onlyAuthority returns (uint256) {
        return _registerVehicleHash(vinHash, registrationNumber, initialOwner);
    }

    function _registerVehicleHash(
        bytes32 vinHash,
        string memory registrationNumber,
        address initialOwner
    ) internal returns (uint256) {
        require(vinHash != bytes32(0), "VIN hash required");
        require(initialOwner != address(0), "Invalid owner");
        require(!vinRegistered[vinHash], "VIN already registered");

        uint256 tokenId = nextTokenId;
        nextTokenId += 1;

        vehicles[tokenId] = Vehicle({
            tokenId: tokenId,
            vinHash: vinHash,
            registrationNumber: registrationNumber,
            currentOwner: initialOwner,
            registeredAt: block.timestamp,
            active: true
        });

        vinRegistered[vinHash] = true;

        _addOwnershipHistory(tokenId, address(0), initialOwner, 0);

        emit VehicleRegistered(tokenId, vinHash, registrationNumber, initialOwner);
        return tokenId;
    }

    function vehicleExists(uint256 tokenId) external view returns (bool) {
        return vehicles[tokenId].active;
    }

    function currentOwner(uint256 tokenId) public view returns (address) {
        require(vehicles[tokenId].active, "Vehicle does not exist");
        return vehicles[tokenId].currentOwner;
    }

    function getVehicle(uint256 tokenId)
        external
        view
        returns (
            uint256 returnedTokenId,
            bytes32 vinHash,
            string memory registrationNumber,
            address owner,
            uint256 registeredAt,
            bool active
        )
    {
        require(vehicles[tokenId].active, "Vehicle does not exist");
        Vehicle memory vehicle = vehicles[tokenId];
        return (
            vehicle.tokenId,
            vehicle.vinHash,
            vehicle.registrationNumber,
            vehicle.currentOwner,
            vehicle.registeredAt,
            vehicle.active
        );
    }

    /**
     * OwnershipTransfer is the only contract allowed to update ownership.
     * This creates a clear dependency: OwnershipTransfer depends on VehicleToken.
     */
    function transferVehicle(
        uint256 tokenId,
        address from,
        address to,
        uint256 transferRequestId
    ) external onlyTransferContract {
        require(vehicles[tokenId].active, "Vehicle does not exist");
        require(vehicles[tokenId].currentOwner == from, "From is not current owner");
        require(to != address(0), "Invalid new owner");

        vehicles[tokenId].currentOwner = to;
        _addOwnershipHistory(tokenId, from, to, transferRequestId);
        emit VehicleOwnershipUpdated(tokenId, from, to);
    }

    function _addOwnershipHistory(
        uint256 tokenId,
        address previousOwner,
        address newOwner,
        uint256 transferRequestId
    ) internal {
        uint256 historyId = nextOwnershipHistoryId;
        nextOwnershipHistoryId += 1;

        ownershipHistory[tokenId].push(OwnershipRecord({
            historyId: historyId,
            tokenId: tokenId,
            previousOwner: previousOwner,
            newOwner: newOwner,
            transferRequestId: transferRequestId,
            timestamp: block.timestamp
        }));

        emit OwnershipHistoryAdded(
            historyId,
            tokenId,
            previousOwner,
            newOwner,
            transferRequestId,
            block.timestamp
        );
    }

    function getOwnershipHistoryCount(uint256 tokenId) external view returns (uint256) {
        require(vehicles[tokenId].active, "Vehicle does not exist");
        return ownershipHistory[tokenId].length;
    }

    function getOwnershipHistoryRecord(uint256 tokenId, uint256 index)
        external
        view
        returns (
            uint256 historyId,
            uint256 returnedTokenId,
            address previousOwner,
            address newOwner,
            uint256 transferRequestId,
            uint256 timestamp
        )
    {
        require(vehicles[tokenId].active, "Vehicle does not exist");
        require(index < ownershipHistory[tokenId].length, "Ownership index out of range");
        OwnershipRecord memory record = ownershipHistory[tokenId][index];
        return (
            record.historyId,
            record.tokenId,
            record.previousOwner,
            record.newOwner,
            record.transferRequestId,
            record.timestamp
        );
    }
}

contract HistoryControl {
    enum RecordType {
        Service,
        Mileage,
        Incident,
        Inspection
    }

    struct HistoryRecord {
        uint256 recordId;
        uint256 tokenId;
        RecordType recordType;
        string description;
        uint256 mileage;
        string documentHash;
        address submittedBy;
        uint256 timestamp;
    }

    address public admin;
    VehicleToken public vehicleToken;
    uint256 public nextRecordId = 1;

    mapping(address => bool) public mechanics;
    mapping(address => bool) public insurers;
    mapping(address => bool) public authorities;
    mapping(uint256 => HistoryRecord[]) private vehicleRecords;

    event MechanicUpdated(address indexed account, bool allowed);
    event InsurerUpdated(address indexed account, bool allowed);
    event AuthorityUpdated(address indexed account, bool allowed);
    event HistoryRecordAdded(
        uint256 indexed recordId,
        uint256 indexed tokenId,
        RecordType recordType,
        uint256 mileage,
        string documentHash,
        address indexed submittedBy
    );

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin can call this");
        _;
    }

    modifier onlyMechanic() {
        require(mechanics[msg.sender], "Only mechanic can call this");
        _;
    }

    modifier onlyInsurer() {
        require(insurers[msg.sender], "Only insurer can call this");
        _;
    }

    modifier onlyAuthority() {
        require(authorities[msg.sender], "Only authority can call this");
        _;
    }

    modifier onlyMechanicOrAuthority() {
        require(mechanics[msg.sender] || authorities[msg.sender], "Only mechanic or authority can call this");
        _;
    }

    constructor(address vehicleTokenAddress) {
        require(vehicleTokenAddress != address(0), "Invalid VehicleToken address");
        admin = msg.sender;
        vehicleToken = VehicleToken(vehicleTokenAddress);
        authorities[msg.sender] = true;
        emit AuthorityUpdated(msg.sender, true);
    }

    function setMechanic(address account, bool allowed) external onlyAdmin {
        require(account != address(0), "Invalid address");
        mechanics[account] = allowed;
        emit MechanicUpdated(account, allowed);
    }

    function setInsurer(address account, bool allowed) external onlyAdmin {
        require(account != address(0), "Invalid address");
        insurers[account] = allowed;
        emit InsurerUpdated(account, allowed);
    }

    function setAuthority(address account, bool allowed) external onlyAdmin {
        require(account != address(0), "Invalid address");
        authorities[account] = allowed;
        emit AuthorityUpdated(account, allowed);
    }

    function addServiceRecord(
        uint256 tokenId,
        uint256 mileage,
        string calldata documentHash,
        string calldata description
    ) external onlyMechanic {
        _addRecord(tokenId, RecordType.Service, mileage, documentHash, description);
    }

    function addMileageRecord(
        uint256 tokenId,
        uint256 mileage,
        string calldata documentHash,
        string calldata description
    ) external onlyMechanicOrAuthority {
        _addRecord(tokenId, RecordType.Mileage, mileage, documentHash, description);
    }

    function addIncidentRecord(
        uint256 tokenId,
        string calldata documentHash,
        string calldata description
    ) external onlyInsurer {
        _addRecord(tokenId, RecordType.Incident, 0, documentHash, description);
    }

    function addInspectionRecord(
        uint256 tokenId,
        uint256 mileage,
        string calldata documentHash,
        string calldata description
    ) external onlyAuthority {
        _addRecord(tokenId, RecordType.Inspection, mileage, documentHash, description);
    }

    function _addRecord(
        uint256 tokenId,
        RecordType recordType,
        uint256 mileage,
        string memory documentHash,
        string memory description
    ) internal {
        require(vehicleToken.vehicleExists(tokenId), "Vehicle does not exist");

        uint256 recordId = nextRecordId;
        nextRecordId += 1;

        HistoryRecord memory record = HistoryRecord({
            recordId: recordId,
            tokenId: tokenId,
            recordType: recordType,
            description: description,
            mileage: mileage,
            documentHash: documentHash,
            submittedBy: msg.sender,
            timestamp: block.timestamp
        });

        vehicleRecords[tokenId].push(record);

        emit HistoryRecordAdded(recordId, tokenId, recordType, mileage, documentHash, msg.sender);
    }

    function getRecordCount(uint256 tokenId) external view returns (uint256) {
        return vehicleRecords[tokenId].length;
    }

    function getRecord(uint256 tokenId, uint256 index)
        external
        view
        returns (
            uint256 recordId,
            uint256 returnedTokenId,
            RecordType recordType,
            string memory description,
            uint256 mileage,
            string memory documentHash,
            address submittedBy,
            uint256 timestamp
        )
    {
        require(index < vehicleRecords[tokenId].length, "Record index out of range");
        HistoryRecord memory record = vehicleRecords[tokenId][index];
        return (
            record.recordId,
            record.tokenId,
            record.recordType,
            record.description,
            record.mileage,
            record.documentHash,
            record.submittedBy,
            record.timestamp
        );
    }
}

contract OwnershipTransfer {
    enum TransferStatus {
        Requested,
        Completed,
        Rejected,
        Cancelled
    }

    struct TransferRequest {
        uint256 requestId;
        uint256 tokenId;
        address seller;
        address buyer;
        uint256 priceWei;
        TransferStatus status;
        uint256 createdAt;
        uint256 completedAt;
        string rejectionReason;
    }

    address public admin;
    VehicleToken public vehicleToken;
    uint256 public nextRequestId = 1;
    bool private locked;

    mapping(uint256 => TransferRequest) public transferRequests;

    event TransferRequested(
        uint256 indexed requestId,
        uint256 indexed tokenId,
        address indexed seller,
        address buyer,
        uint256 priceWei
    );
    event TransferCompleted(
        uint256 indexed requestId,
        uint256 indexed tokenId,
        address indexed seller,
        address buyer,
        uint256 priceWei
    );
    event TransferRejected(
        uint256 indexed requestId,
        uint256 indexed tokenId,
        string reason
    );
    event TransferCancelled(
        uint256 indexed requestId,
        uint256 indexed tokenId,
        string reason
    );

    modifier nonReentrant() {
        require(!locked, "Re-entrant call blocked");
        locked = true;
        _;
        locked = false;
    }

    constructor(address vehicleTokenAddress) {
        require(vehicleTokenAddress != address(0), "Invalid VehicleToken address");
        admin = msg.sender;
        vehicleToken = VehicleToken(vehicleTokenAddress);
    }

    function verifyOwner(uint256 tokenId, address account) public view returns (bool) {
        if (!vehicleToken.vehicleExists(tokenId)) {
            return false;
        }
        return vehicleToken.currentOwner(tokenId) == account;
    }

    function requestTransfer(
        uint256 tokenId,
        address buyer,
        uint256 priceWei
    ) external returns (uint256) {
        require(vehicleToken.vehicleExists(tokenId), "Vehicle does not exist");
        require(vehicleToken.currentOwner(tokenId) == msg.sender, "Only current owner can request transfer");
        require(buyer != address(0), "Invalid buyer");
        require(buyer != msg.sender, "Buyer cannot be seller");

        uint256 requestId = nextRequestId;
        nextRequestId += 1;

        transferRequests[requestId] = TransferRequest({
            requestId: requestId,
            tokenId: tokenId,
            seller: msg.sender,
            buyer: buyer,
            priceWei: priceWei,
            status: TransferStatus.Requested,
            createdAt: block.timestamp,
            completedAt: 0,
            rejectionReason: ""
        });

        emit TransferRequested(requestId, tokenId, msg.sender, buyer, priceWei);
        return requestId;
    }

    function acceptTransfer(uint256 requestId) external payable nonReentrant {
        TransferRequest storage request = transferRequests[requestId];
        require(request.requestId != 0, "Transfer request does not exist");
        require(request.status == TransferStatus.Requested, "Transfer is not pending");
        require(msg.sender == request.buyer, "Only buyer can accept");
        require(msg.value == request.priceWei, "Incorrect payment amount");

        if (vehicleToken.currentOwner(request.tokenId) != request.seller) {
            request.status = TransferStatus.Rejected;
            request.rejectionReason = "Seller is no longer current owner";

            if (msg.value > 0) {
                (bool refunded, ) = payable(request.buyer).call{value: msg.value}("");
                require(refunded, "Refund failed");
            }

            emit TransferRejected(requestId, request.tokenId, request.rejectionReason);
            return;
        }

        request.status = TransferStatus.Completed;
        request.completedAt = block.timestamp;

        vehicleToken.transferVehicle(request.tokenId, request.seller, request.buyer, requestId);

        if (msg.value > 0) {
            (bool paid, ) = payable(request.seller).call{value: msg.value}("");
            require(paid, "Payment to seller failed");
        }

        emit TransferCompleted(
            requestId,
            request.tokenId,
            request.seller,
            request.buyer,
            request.priceWei
        );
    }

    function rejectTransfer(uint256 requestId, string calldata reason) external {
        TransferRequest storage request = transferRequests[requestId];
        require(request.requestId != 0, "Transfer request does not exist");
        require(request.status == TransferStatus.Requested, "Transfer is not pending");
        require(msg.sender == request.buyer, "Only buyer can reject");

        request.status = TransferStatus.Rejected;
        request.rejectionReason = reason;

        emit TransferRejected(requestId, request.tokenId, reason);
    }

    function cancelTransfer(uint256 requestId, string calldata reason) external {
        TransferRequest storage request = transferRequests[requestId];
        require(request.requestId != 0, "Transfer request does not exist");
        require(request.status == TransferStatus.Requested, "Transfer is not pending");
        require(msg.sender == request.seller, "Only seller can cancel");

        request.status = TransferStatus.Cancelled;
        request.rejectionReason = reason;

        emit TransferCancelled(requestId, request.tokenId, reason);
    }

    function getTransferRequest(uint256 requestId)
        external
        view
        returns (
            uint256 returnedRequestId,
            uint256 tokenId,
            address seller,
            address buyer,
            uint256 priceWei,
            TransferStatus status,
            uint256 createdAt,
            uint256 completedAt,
            string memory rejectionReason
        )
    {
        TransferRequest memory request = transferRequests[requestId];
        require(request.requestId != 0, "Transfer request does not exist");
        return (
            request.requestId,
            request.tokenId,
            request.seller,
            request.buyer,
            request.priceWei,
            request.status,
            request.createdAt,
            request.completedAt,
            request.rejectionReason
        );
    }
}
