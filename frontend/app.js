const vehicleTokenAbi = [
  "function admin() external view returns (address)",
  "function authorities(address) external view returns (bool)",
  "function setAuthority(address account, bool allowed) external",
  "function setHistoryContract(address account) external",
  "function setTransferContract(address account) external",
  "function historyContract() external view returns (address)",
  "function transferContract() external view returns (address)",
  "function registerVehicle(string vin, string registrationNumber, address initialOwner) external returns (uint256)",
  "function vehicleExists(uint256 tokenId) external view returns (bool)",
  "function currentOwner(uint256 tokenId) external view returns (address)",
  "function getVehicle(uint256 tokenId) external view returns (uint256, bytes32, string, address, uint256, bool)",
  "function getOwnershipHistoryCount(uint256 tokenId) external view returns (uint256)",
  "function getOwnershipHistoryRecord(uint256 tokenId, uint256 index) external view returns (uint256, uint256, address, address, uint256, uint256)"
];

const historyControlAbi = [
  "function admin() external view returns (address)",
  "function mechanics(address) external view returns (bool)",
  "function insurers(address) external view returns (bool)",
  "function authorities(address) external view returns (bool)",
  "function setMechanic(address account, bool allowed) external",
  "function setInsurer(address account, bool allowed) external",
  "function setAuthority(address account, bool allowed) external",
  "function addServiceRecord(uint256 tokenId, uint256 mileage, string documentHash, string description) external",
  "function addMileageRecord(uint256 tokenId, uint256 mileage, string documentHash, string description) external",
  "function addIncidentRecord(uint256 tokenId, string documentHash, string description) external",
  "function addInspectionRecord(uint256 tokenId, uint256 mileage, string documentHash, string description) external",
  "function getRecordCount(uint256 tokenId) external view returns (uint256)",
  "function getRecord(uint256 tokenId, uint256 index) external view returns (uint256, uint256, uint8, string, uint256, string, address, uint256)"
];

const ownershipTransferAbi = [
  "function verifyOwner(uint256 tokenId, address account) external view returns (bool)",
  "function requestTransfer(uint256 tokenId, address buyer, uint256 priceWei) external returns (uint256)",
  "function acceptTransfer(uint256 requestId) external payable",
  "function rejectTransfer(uint256 requestId, string reason) external",
  "function cancelTransfer(uint256 requestId, string reason) external",
  "function getTransferRequest(uint256 requestId) external view returns (uint256, uint256, address, address, uint256, uint8, uint256, uint256, string)"
];

let provider;
let signer;
let vehicleToken;
let historyControl;
let ownershipTransfer;

const $ = (id) => document.getElementById(id);
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function output(message, data) {
  const text = data === undefined ? message : `${message}\n${JSON.stringify(data, null, 2)}`;
  $("output").textContent = text;
}

function feedback(message, type = "info") {
  const el = $("actionFeedback");
  if (!el) return;
  el.textContent = message;
  el.className = `feedback ${type}`;
}

function normaliseAddress(address) {
  return String(address || "").toLowerCase();
}

function requireAddress(address, label = "address") {
  if (!ethers.utils.isAddress(address)) {
    throw new Error(`Enter a valid ${label}.`);
  }
}

function getFriendlyError(err) {
  const raw = err?.reason || err?.data?.message || err?.error?.message || err?.message || String(err);

  if (raw.includes("Only admin can call this")) return "Only the admin/deployer wallet can run this function.";
  if (raw.includes("Only authority can call this")) return "Only an authorised authority wallet can run this function.";
  if (raw.includes("Only mechanic can call this")) return "Only an approved mechanic wallet can add this record.";
  if (raw.includes("Only insurer can call this")) return "Only an approved insurer wallet can add this record.";
  if (raw.includes("Only mechanic or authority can call this")) return "Only an approved mechanic or history authority can add this mileage record.";
  if (raw.includes("Only buyer can reject")) return "Only the buyer account can reject this transfer. Switch MetaMask to the buyer account.";
  if (raw.includes("Only seller can cancel")) return "Only the seller account can cancel this transfer. Switch MetaMask to the seller account.";
  if (raw.includes("Only buyer can accept")) return "Only the buyer account can accept this transfer. Switch MetaMask to the buyer account.";
  if (raw.includes("Only current owner can request transfer")) return "Only the current owner/seller can request this transfer. Switch MetaMask to the seller account.";
  if (raw.includes("Incorrect payment amount")) return "The payment amount does not match the transfer request price. Use 0 if the request price is 0.";
  if (raw.includes("Transfer is not pending")) return "This transfer request is no longer pending. It may already be completed, rejected, or cancelled.";
  if (raw.includes("VIN already registered")) return "This VIN is already registered on this deployment. Use a new VIN or redeploy the contracts.";
  if (raw.includes("Only transfer contract can call this")) return "VehicleToken does not recognise this OwnershipTransfer contract. Run Admin Setup > Set HistoryControl + OwnershipTransfer.";
  if (raw.includes("user rejected")) return "Transaction was rejected in MetaMask.";

  return raw;
}

async function getCurrentAccount() {
  if (!signer) throw new Error("Connect MetaMask first.");
  return normaliseAddress(await signer.getAddress());
}

function getSavedAddresses() {
  return {
    vehicleTokenAddress: localStorage.getItem("vehicleTokenAddress") || "",
    historyControlAddress: localStorage.getItem("historyControlAddress") || "",
    ownershipTransferAddress: localStorage.getItem("ownershipTransferAddress") || ""
  };
}

function loadSavedAddresses() {
  const saved = getSavedAddresses();
  $("vehicleTokenAddress").value = saved.vehicleTokenAddress;
  $("historyControlAddress").value = saved.historyControlAddress;
  $("ownershipTransferAddress").value = saved.ownershipTransferAddress;
}

function saveAddresses() {
  const vt = $("vehicleTokenAddress").value.trim();
  const hc = $("historyControlAddress").value.trim();
  const ot = $("ownershipTransferAddress").value.trim();

  requireAddress(vt, "VehicleToken contract address");
  requireAddress(hc, "HistoryControl contract address");
  requireAddress(ot, "OwnershipTransfer contract address");

  localStorage.setItem("vehicleTokenAddress", vt);
  localStorage.setItem("historyControlAddress", hc);
  localStorage.setItem("ownershipTransferAddress", ot);
  initialiseContracts();
  feedback("Contract addresses saved.", "success");
  output("Contract addresses saved.");
}

function initialiseContracts() {
  if (!signer) return;
  const vt = $("vehicleTokenAddress").value.trim();
  const hc = $("historyControlAddress").value.trim();
  const ot = $("ownershipTransferAddress").value.trim();

  if (ethers.utils.isAddress(vt)) {
    vehicleToken = new ethers.Contract(vt, vehicleTokenAbi, signer);
  }
  if (ethers.utils.isAddress(hc)) {
    historyControl = new ethers.Contract(hc, historyControlAbi, signer);
  }
  if (ethers.utils.isAddress(ot)) {
    ownershipTransfer = new ethers.Contract(ot, ownershipTransferAbi, signer);
  }
}

async function connectWallet() {
  if (!window.ethereum) {
    output("MetaMask was not found. Please install MetaMask and try again.");
    return;
  }

  provider = new ethers.providers.Web3Provider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  signer = provider.getSigner();

  const address = await signer.getAddress();
  const network = await provider.getNetwork();

  $("walletAddress").textContent = address;
  $("networkName").textContent = `${network.name} (${network.chainId})`;

  initialiseContracts();
  feedback(`Wallet connected: ${address}`, "success");
  output("Wallet connected.");
}

function requireContracts(names = ["vehicleToken", "historyControl", "ownershipTransfer"]) {
  if (names.includes("vehicleToken") && !vehicleToken) throw new Error("VehicleToken contract not loaded.");
  if (names.includes("historyControl") && !historyControl) throw new Error("HistoryControl contract not loaded.");
  if (names.includes("ownershipTransfer") && !ownershipTransfer) throw new Error("OwnershipTransfer contract not loaded.");
}

async function waitForTx(tx, message) {
  feedback("Transaction submitted. Waiting for blockchain confirmation...", "info");
  output(`${message}\nWaiting for transaction: ${tx.hash}`);
  const receipt = await tx.wait();
  feedback(`Confirmed: ${message}`, "success");
  output(`${message}\nConfirmed in block ${receipt.blockNumber}.\nTransaction: ${tx.hash}`);
  return receipt;
}

async function assertVehicleTokenAdmin() {
  requireContracts(["vehicleToken"]);
  const current = await getCurrentAccount();
  const admin = normaliseAddress(await vehicleToken.admin());
  if (current !== admin) throw new Error(`Only the VehicleToken admin can do this. Current wallet: ${current}. Admin: ${admin}.`);
}

async function assertHistoryControlAdmin() {
  requireContracts(["historyControl"]);
  const current = await getCurrentAccount();
  const admin = normaliseAddress(await historyControl.admin());
  if (current !== admin) throw new Error(`Only the HistoryControl admin can do this. Current wallet: ${current}. Admin: ${admin}.`);
}

async function assertVehicleAuthority() {
  requireContracts(["vehicleToken"]);
  const current = await getCurrentAccount();
  const allowed = await vehicleToken.authorities(current);
  if (!allowed) throw new Error(`This wallet does not have VehicleToken authority permission. Current wallet: ${current}.`);
}

async function assertHistoryAuthority() {
  requireContracts(["historyControl"]);
  const current = await getCurrentAccount();
  const allowed = await historyControl.authorities(current);
  if (!allowed) throw new Error(`This wallet does not have HistoryControl authority permission. Current wallet: ${current}.`);
}

async function assertMechanic() {
  requireContracts(["historyControl"]);
  const current = await getCurrentAccount();
  const allowed = await historyControl.mechanics(current);
  if (!allowed) throw new Error(`This wallet does not have mechanic permission. Current wallet: ${current}.`);
}

async function assertInsurer() {
  requireContracts(["historyControl"]);
  const current = await getCurrentAccount();
  const allowed = await historyControl.insurers(current);
  if (!allowed) throw new Error(`This wallet does not have insurer permission. Current wallet: ${current}.`);
}

async function assertMechanicOrHistoryAuthority() {
  requireContracts(["historyControl"]);
  const current = await getCurrentAccount();
  const isMechanic = await historyControl.mechanics(current);
  const isAuthority = await historyControl.authorities(current);
  if (!isMechanic && !isAuthority) throw new Error(`This wallet must be either a mechanic or history authority. Current wallet: ${current}.`);
}

async function assertCurrentOwner(tokenId) {
  requireContracts(["vehicleToken"]);
  const current = await getCurrentAccount();
  const owner = normaliseAddress(await vehicleToken.currentOwner(tokenId));
  if (current !== owner) throw new Error(`Only the current owner/seller can do this. Current wallet: ${current}. Current owner: ${owner}.`);
}

async function getTransferRequestObject(requestId) {
  requireContracts(["ownershipTransfer"]);
  const r = await ownershipTransfer.getTransferRequest(requestId);
  return {
    requestId: r[0].toString(),
    tokenId: r[1].toString(),
    seller: r[2],
    buyer: r[3],
    priceWei: r[4],
    statusNumber: Number(r[5]),
    createdAt: r[6],
    completedAt: r[7],
    rejectionReason: r[8]
  };
}

async function assertBuyerForRequest(requestId) {
  const request = await getTransferRequestObject(requestId);
  const current = await getCurrentAccount();
  const buyer = normaliseAddress(request.buyer);
  if (current !== buyer) throw new Error(`Only the buyer can do this. Current wallet: ${current}. Buyer wallet: ${buyer}.`);
  return request;
}

async function assertSellerForRequest(requestId) {
  const request = await getTransferRequestObject(requestId);
  const current = await getCurrentAccount();
  const seller = normaliseAddress(request.seller);
  if (current !== seller) throw new Error(`Only the seller can do this. Current wallet: ${current}. Seller wallet: ${seller}.`);
  return request;
}

async function wireContracts() {
  await assertVehicleTokenAdmin();
  const historyAddress = $("historyControlAddress").value.trim();
  const transferAddress = $("ownershipTransferAddress").value.trim();
  requireAddress(historyAddress, "HistoryControl contract address");
  requireAddress(transferAddress, "OwnershipTransfer contract address");

  let tx = await vehicleToken.setHistoryContract(historyAddress);
  await waitForTx(tx, "HistoryControl address set in VehicleToken.");

  tx = await vehicleToken.setTransferContract(transferAddress);
  await waitForTx(tx, "OwnershipTransfer address set in VehicleToken.");
}

async function setVehicleAuthority(allowed) {
  await assertVehicleTokenAdmin();
  const account = $("roleAddress").value.trim();
  requireAddress(account, "stakeholder wallet address");
  const tx = await vehicleToken.setAuthority(account, allowed);
  await waitForTx(tx, allowed ? "Vehicle authority role granted." : "Vehicle authority role revoked.");
}

async function setHistoryAuthority(allowed) {
  await assertHistoryControlAdmin();
  const account = $("roleAddress").value.trim();
  requireAddress(account, "stakeholder wallet address");
  const tx = await historyControl.setAuthority(account, allowed);
  await waitForTx(tx, allowed ? "History authority role granted." : "History authority role revoked.");
}

async function setMechanic(allowed) {
  await assertHistoryControlAdmin();
  const account = $("roleAddress").value.trim();
  requireAddress(account, "stakeholder wallet address");
  const tx = await historyControl.setMechanic(account, allowed);
  await waitForTx(tx, allowed ? "Mechanic role granted." : "Mechanic role revoked.");
}

async function setInsurer(allowed) {
  await assertHistoryControlAdmin();
  const account = $("roleAddress").value.trim();
  requireAddress(account, "stakeholder wallet address");
  const tx = await historyControl.setInsurer(account, allowed);
  await waitForTx(tx, allowed ? "Insurer role granted." : "Insurer role revoked.");
}

async function checkRoles() {
  requireContracts(["vehicleToken", "historyControl"]);
  const account = $("roleAddress").value.trim();
  requireAddress(account, "stakeholder wallet address");
  const [vehicleAuthority, historyAuthority, mechanic, insurer] = await Promise.all([
    vehicleToken.authorities(account),
    historyControl.authorities(account),
    historyControl.mechanics(account),
    historyControl.insurers(account)
  ]);
  output("Stakeholder role check:", {
    account,
    vehicleAuthority,
    historyAuthority,
    mechanic,
    insurer
  });
}

async function registerVehicle() {
  await assertVehicleAuthority();
  const vin = $("vin").value.trim();
  const rego = $("rego").value.trim();
  const owner = $("initialOwner").value.trim();
  requireAddress(owner, "initial owner/seller address");
  const tx = await vehicleToken.registerVehicle(vin, rego, owner);
  await waitForTx(tx, "Vehicle registration submitted. Token ID will usually be 1 for the first vehicle.");
}

async function authorityAddInspectionRecord() {
  await assertHistoryAuthority();
  const tokenId = $("authorityTokenId").value;
  const mileage = $("authorityMileage").value;
  const docHash = $("authorityDocHash").value;
  const desc = $("authorityDescription").value;
  const tx = await historyControl.addInspectionRecord(tokenId, mileage, docHash, desc);
  await waitForTx(tx, "Inspection record added by authority.");
}

async function authorityAddMileageRecord() {
  await assertMechanicOrHistoryAuthority();
  const tokenId = $("authorityTokenId").value;
  const mileage = $("authorityMileage").value;
  const docHash = $("authorityDocHash").value;
  const desc = $("authorityDescription").value;
  const tx = await historyControl.addMileageRecord(tokenId, mileage, docHash, desc);
  await waitForTx(tx, "Official mileage record added.");
}

async function addServiceRecord() {
  await assertMechanic();
  const tokenId = $("mechanicTokenId").value;
  const mileage = $("mechanicMileage").value;
  const docHash = $("mechanicDocHash").value;
  const desc = $("mechanicDescription").value;
  const tx = await historyControl.addServiceRecord(tokenId, mileage, docHash, desc);
  await waitForTx(tx, "Service record added by mechanic.");
}

async function mechanicAddMileageRecord() {
  await assertMechanicOrHistoryAuthority();
  const tokenId = $("mechanicTokenId").value;
  const mileage = $("mechanicMileage").value;
  const docHash = $("mechanicDocHash").value;
  const desc = $("mechanicDescription").value;
  const tx = await historyControl.addMileageRecord(tokenId, mileage, docHash, desc);
  await waitForTx(tx, "Mileage record added by mechanic.");
}

async function addIncidentRecord() {
  await assertInsurer();
  const tokenId = $("insurerTokenId").value;
  const docHash = $("insurerDocHash").value;
  const desc = $("insurerDescription").value;
  const tx = await historyControl.addIncidentRecord(tokenId, docHash, desc);
  await waitForTx(tx, "Incident/insurance record added by insurer.");
}

async function requestTransfer() {
  requireContracts(["ownershipTransfer", "vehicleToken"]);
  const tokenId = $("sellerTransferTokenId").value;
  await assertCurrentOwner(tokenId);
  const buyer = $("buyerAddress").value.trim();
  requireAddress(buyer, "buyer address");
  const priceWei = ethers.utils.parseEther($("priceEth").value || "0");
  const tx = await ownershipTransfer.requestTransfer(tokenId, buyer, priceWei);
  await waitForTx(tx, "Transfer requested. Request ID will usually be 1 for the first request.");
}

async function cancelTransfer() {
  requireContracts(["ownershipTransfer"]);
  const requestId = $("sellerRequestId").value;
  await assertSellerForRequest(requestId);
  const reason = $("sellerCancelReason").value.trim() || "Seller cancelled the transfer request";
  const tx = await ownershipTransfer.cancelTransfer(requestId, reason);
  await waitForTx(tx, "Transfer cancelled by seller.");
}

async function acceptTransfer() {
  requireContracts(["ownershipTransfer"]);
  const requestId = $("buyerRequestId").value;
  await assertBuyerForRequest(requestId);
  const paymentWei = ethers.utils.parseEther($("paymentEth").value || "0");
  const tx = await ownershipTransfer.acceptTransfer(requestId, { value: paymentWei });
  await waitForTx(tx, "Transfer accepted by buyer.");
}

async function rejectTransfer() {
  requireContracts(["ownershipTransfer"]);
  const requestId = $("buyerRequestId").value;
  await assertBuyerForRequest(requestId);
  const reason = $("buyerRejectReason").value.trim() || "Buyer rejected the transfer";
  const tx = await ownershipTransfer.rejectTransfer(requestId, reason);
  await waitForTx(tx, "Transfer rejected by buyer.");
}

async function viewTransferRequestById(requestId) {
  requireContracts(["ownershipTransfer"]);
  const r = await ownershipTransfer.getTransferRequest(requestId);
  const statuses = ["Requested", "Completed", "Rejected", "Cancelled"];
  output("Transfer request:", {
    requestId: r[0].toString(),
    tokenId: r[1].toString(),
    seller: r[2],
    buyer: r[3],
    priceWei: r[4].toString(),
    priceEth: ethers.utils.formatEther(r[4]),
    status: statuses[Number(r[5])],
    createdAt: new Date(r[6].toNumber() * 1000).toLocaleString(),
    completedAt: r[7].toString() === "0" ? "Not completed" : new Date(r[7].toNumber() * 1000).toLocaleString(),
    rejectionOrCancelReason: r[8]
  });
}

async function sellerViewTransferRequest() {
  await viewTransferRequestById($("sellerRequestId").value);
}

async function buyerViewTransferRequest() {
  await viewTransferRequestById($("buyerRequestId").value);
}

async function viewVehicleById(tokenId) {
  requireContracts(["vehicleToken"]);
  const v = await vehicleToken.getVehicle(tokenId);
  output("Vehicle details:", {
    tokenId: v[0].toString(),
    vinHash: v[1],
    registrationNumber: v[2],
    currentOwner: v[3],
    registeredAt: new Date(v[4].toNumber() * 1000).toLocaleString(),
    active: v[5]
  });
}

async function viewOwnerById(tokenId) {
  requireContracts(["vehicleToken"]);
  const owner = await vehicleToken.currentOwner(tokenId);
  output(`Current owner of token ${tokenId}: ${owner}`);
}

async function viewOwnershipHistoryById(tokenId) {
  requireContracts(["vehicleToken"]);
  const count = await vehicleToken.getOwnershipHistoryCount(tokenId);
  const records = [];

  for (let i = 0; i < count.toNumber(); i++) {
    const r = await vehicleToken.getOwnershipHistoryRecord(tokenId, i);
    records.push({
      historyId: r[0].toString(),
      tokenId: r[1].toString(),
      previousOwner: normaliseAddress(r[2]) === normaliseAddress(ZERO_ADDRESS) ? "Initial registration" : r[2],
      newOwner: r[3],
      transferRequestId: r[4].toString() === "0" ? "Registration" : r[4].toString(),
      timestamp: new Date(r[5].toNumber() * 1000).toLocaleString()
    });
  }

  output(`Ownership history for vehicle ${tokenId}:`, records);
}

async function viewHistoryById(tokenId) {
  requireContracts(["historyControl"]);
  const count = await historyControl.getRecordCount(tokenId);
  const typeNames = ["Service", "Mileage", "Incident", "Inspection"];
  const records = [];

  for (let i = 0; i < count.toNumber(); i++) {
    const r = await historyControl.getRecord(tokenId, i);
    records.push({
      recordId: r[0].toString(),
      tokenId: r[1].toString(),
      recordType: typeNames[Number(r[2])],
      description: r[3],
      mileage: r[4].toString(),
      documentHash: r[5],
      submittedBy: r[6],
      timestamp: new Date(r[7].toNumber() * 1000).toLocaleString()
    });
  }

  output(`History records for vehicle ${tokenId}:`, records);
}

async function verifyOwner() {
  requireContracts(["ownershipTransfer"]);
  const tokenId = $("verifyTokenId").value;
  const account = $("verifyOwnerAddress").value.trim();
  requireAddress(account, "wallet address to check");
  const isOwner = await ownershipTransfer.verifyOwner(tokenId, account);
  output("Ownership verification:", { tokenId, account, isCurrentOwner: isOwner });
}

function showPage(pageId) {
  document.querySelectorAll(".page").forEach((page) => page.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.remove("active"));
  const page = $(pageId);
  if (page) page.classList.add("active");
  const btn = document.querySelector(`.nav-btn[data-page="${pageId}"]`);
  if (btn) btn.classList.add("active");
}

function bind(id, fn) {
  const button = $(id);
  if (!button) return;
  button.addEventListener("click", async () => {
    const originalText = button.textContent;
    try {
      button.disabled = true;
      button.textContent = "Processing...";
      feedback(`Processing: ${originalText}`, "info");
      await fn();
    } catch (err) {
      console.error(err);
      const friendly = getFriendlyError(err);
      feedback(`Failed: ${friendly}`, "error");
      output(`Error: ${friendly}`);
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });
}

window.addEventListener("load", () => {
  loadSavedAddresses();

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => showPage(btn.dataset.page));
  });

  if (window.ethereum) {
    window.ethereum.on("accountsChanged", () => connectWallet().catch(console.error));
    window.ethereum.on("chainChanged", () => window.location.reload());
  }

  bind("connectBtn", connectWallet);
  bind("saveAddressesBtn", saveAddresses);
  bind("wireContractsBtn", wireContracts);

  bind("grantVehicleAuthorityBtn", () => setVehicleAuthority(true));
  bind("revokeVehicleAuthorityBtn", () => setVehicleAuthority(false));
  bind("grantHistoryAuthorityBtn", () => setHistoryAuthority(true));
  bind("revokeHistoryAuthorityBtn", () => setHistoryAuthority(false));
  bind("grantMechanicBtn", () => setMechanic(true));
  bind("revokeMechanicBtn", () => setMechanic(false));
  bind("grantInsurerBtn", () => setInsurer(true));
  bind("revokeInsurerBtn", () => setInsurer(false));
  bind("checkRolesBtn", checkRoles);

  bind("registerVehicleBtn", registerVehicle);
  bind("authorityAddInspectionBtn", authorityAddInspectionRecord);
  bind("authorityAddMileageBtn", authorityAddMileageRecord);

  bind("addServiceBtn", addServiceRecord);
  bind("mechanicAddMileageBtn", mechanicAddMileageRecord);
  bind("addIncidentBtn", addIncidentRecord);

  bind("requestTransferBtn", requestTransfer);
  bind("cancelTransferBtn", cancelTransfer);
  bind("sellerViewTransferBtn", sellerViewTransferRequest);

  bind("acceptTransferBtn", acceptTransfer);
  bind("rejectTransferBtn", rejectTransfer);
  bind("buyerViewTransferBtn", buyerViewTransferRequest);

  bind("buyerViewVehicleBtn", () => viewVehicleById($("buyerViewTokenId").value));
  bind("buyerViewHistoryBtn", () => viewHistoryById($("buyerViewTokenId").value));
  bind("buyerViewOwnershipHistoryBtn", () => viewOwnershipHistoryById($("buyerViewTokenId").value));

  bind("viewVehicleBtn", () => viewVehicleById($("viewTokenId").value));
  bind("viewOwnerBtn", () => viewOwnerById($("viewTokenId").value));
  bind("viewOwnershipHistoryBtn", () => viewOwnershipHistoryById($("viewTokenId").value));
  bind("viewHistoryBtn", () => viewHistoryById($("viewTokenId").value));
  bind("verifyOwnerBtn", verifyOwner);
});
