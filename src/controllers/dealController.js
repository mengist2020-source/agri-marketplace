// src/controllers/dealController.js
const prisma = require('../db'); // Make sure this path matches your db.js file

// 1. Buyer Submits Escrow Transaction Number
const submitEscrow = async (req, res) => {
  try {
    const { id } = req.params;
    const { escrowTxnNumber, paymentMethod } = req.body;

    if (!escrowTxnNumber) return res.status(400).json({ error: "Transaction number required" });

    const deal = await prisma.deal.update({
      where: { id },
      data: {
        escrowTxnNumber,
        paymentMethod,
        status: "PENDING_ESCROW_VERIFICATION",
      },
    });

    res.status(200).json({ message: "Escrow submitted", deal });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 2. Admin Verifies Escrow and Fixes Signing Time
const verifyEscrowAndFixTime = async (req, res) => {
  try {
    const { id } = req.params;
    const { signingDateTime, signingLocation } = req.body;

    const deal = await prisma.deal.update({
      where: { id },
      data: {
        status: "SIGNATURE_INITIATED",
        signingDateTime: new Date(signingDateTime),
        signingLocation,
      },
    });

    res.status(200).json({ message: "Time fixed and signature initiated", deal });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 3. Admin Completes Signing & Branches Flow (ECX or Direct)
const completeSigning = async (req, res) => {
  try {
    const { id } = req.params;
    const { contractType, ecxContractNumber, ecxReceiptUrl, kycVerified } = req.body;

    if (!kycVerified) return res.status(400).json({ error: "KYC must be verified" });

    let updateData = {
      kycVerified: true,
      contractType,
    };

    if (contractType === "ECX") {
      updateData.status = "ECX_PROCESSING";
      updateData.ecxContractNumber = ecxContractNumber;
      updateData.ecxReceiptUrl = ecxReceiptUrl;
    } else {
      updateData.status = "AWAITING_FINAL_PAYMENT";
    }

    const deal = await prisma.deal.update({
      where: { id },
      data: updateData,
    });

    res.status(200).json({ message: "Signing complete. Flow updated.", deal });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 4. Buyer Submits Final Payment (Direct Path Only)
const submitFinalPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { finalPaymentTxn } = req.body;

    const deal = await prisma.deal.update({
      where: { id },
      data: {
        status: "PENDING_FINAL_VERIFICATION",
        finalPaymentTxn,
      },
    });

    res.status(200).json({ message: "Final payment submitted", deal });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 5. Get Single Deal (For the frontend to load data)
const getDeal = async (req, res) => {
  try {
    const { id } = req.params;
    const deal = await prisma.deal.findUnique({ where: { id } });
    if (!deal) return res.status(404).json({ error: "Deal not found" });
    res.status(200).json(deal);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  submitEscrow,
  verifyEscrowAndFixTime,
  completeSigning,
  submitFinalPayment,
  getDeal
};
