// ────────────────────────────────────────────────────────────
// Database Seed Script
// Migrates existing client-seed.js data + creates admin users
// Run: node prisma/seed.js
// ────────────────────────────────────────────────────────────

require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcrypt");
const path = require("path");

const prisma = new PrismaClient();

// Load the existing client seed data
// The file uses `window.L2B_CLIENT_SEED = {...}` — we mock `window` globally
const fs = require("fs");
global.window = {};
const seedContent = fs.readFileSync(path.join(__dirname, "..", "client-seed.js"), "utf8")
  .replace(/^\uFEFF/, ""); // Strip BOM
new Function("window", seedContent)(global.window);
const SEED = global.window.L2B_CLIENT_SEED || {};

async function main() {
  console.log("🌱 Starting database seed...\n");

  // ── 1. Seed admin users ─────────────────────────────────
  console.log("  Creating admin users...");
  const ayushiHash = await bcrypt.hash(process.env.ADMIN_AYUSHI_PASSWORD || "L2B@Ayushi2026!", 12);
  const rohitHash = await bcrypt.hash(process.env.ADMIN_ROHIT_PASSWORD || "L2B@Rohit2026!", 12);

  await prisma.user.upsert({
    where: { email: "ayushi@lovetobag.com" },
    update: {},
    create: {
      email: "ayushi@lovetobag.com",
      name: "Ayushi",
      passwordHash: ayushiHash,
      role: "ADMIN",
    },
  });

  await prisma.user.upsert({
    where: { email: "rohit@lovetobag.com" },
    update: {},
    create: {
      email: "rohit@lovetobag.com",
      name: "Rohit",
      passwordHash: rohitHash,
      role: "ADMIN",
    },
  });
  console.log("  ✓ Admin users created (Ayushi + Rohit)\n");

  // ── 2. Seed customers ───────────────────────────────────
  const customers = SEED.customers || [];
  if (customers.length) {
    console.log(`  Seeding ${customers.length} customers...`);
    for (const c of customers) {
      await prisma.customer.upsert({
        where: { id: c.id },
        update: {},
        create: {
          id: c.id,
          number: c.number || c.id,
          type: c.type === "B2B" ? "B2B" : "B2C",
          name: c.name || "",
          phone: c.phone || "",
          email: c.email || "",
          gst: c.gst || "",
          address: c.address || "",
          city: c.city || "",
          pincode: c.pincode || "",
          state: c.state || "",
          status: c.status || "Active",
          source: c.source || "",
        },
      });
    }
    console.log(`  ✓ ${customers.length} customers seeded\n`);
  }

  // ── 3. Seed SKUs ────────────────────────────────────────
  const skus = SEED.skus || [];
  if (skus.length) {
    console.log(`  Seeding ${skus.length} SKUs...`);
    for (const s of skus) {
      await prisma.sku.upsert({
        where: { id: s.id },
        update: {},
        create: {
          id: s.id,
          designName: s.designName || s.id,
          shape: s.shape || "Bag",
          color: s.color || "",
          mrp: Math.round(Number(s.mrp || 0)),
          salePrice: Math.round(Number(s.salePrice || 0)),
          gstRate: Number(s.gstRate || 12),
          stock: Math.max(0, Math.round(Number(s.stock || 0))),
          source: s.source || "",
        },
      });
    }
    console.log(`  ✓ ${skus.length} SKUs seeded\n`);
  }

  // ── 4. Seed vendors ─────────────────────────────────────
  const vendors = SEED.vendors || [];
  if (vendors.length) {
    console.log(`  Seeding ${vendors.length} vendors...`);
    for (const v of vendors) {
      const stageTypes = (v.stageTypes || ["JW"]).map((s) =>
        s.toUpperCase() === "WIP" ? "WIP" : "JW"
      );

      await prisma.vendor.upsert({
        where: { id: v.id },
        update: {},
        create: {
          id: v.id,
          name: v.name || "",
          phone: v.phone || "",
          leadTimeDays: Number(v.leadTimeDays || 0),
          gst: v.gst || "",
          pan: v.pan || "",
          tdsRate: Number(v.tdsRate || 0),
          stageTypes,
        },
      });

      // Seed vendor-SKU rates
      const skuIds = v.skuIds || [];
      const rates = v.rates || {};
      for (const skuId of skuIds) {
        // Check SKU exists first
        const skuExists = await prisma.sku.findUnique({ where: { id: skuId } });
        if (!skuExists) continue;

        await prisma.vendorSkuRate.upsert({
          where: { vendorId_skuId: { vendorId: v.id, skuId } },
          update: { rate: Math.round(Number(rates[skuId] || 0)) },
          create: {
            vendorId: v.id,
            skuId,
            rate: Math.round(Number(rates[skuId] || 0)),
          },
        });
      }
    }
    console.log(`  ✓ ${vendors.length} vendors seeded\n`);
  }

  // ── 5. Seed sales orders ────────────────────────────────
  const salesOrders = SEED.salesOrders || [];
  if (salesOrders.length) {
    console.log(`  Seeding ${salesOrders.length} sales orders...`);
    for (const so of salesOrders) {
      // Ensure customer exists
      const customerExists = await prisma.customer.findUnique({ where: { id: so.customerId || "UNKNOWN" } });
      let customerId = so.customerId;
      if (!customerExists) {
        // Create an inline customer
        customerId = `SO-CUST-${so.id.replace(/\W+/g, "-")}`;
        await prisma.customer.upsert({
          where: { id: customerId },
          update: {},
          create: {
            id: customerId,
            number: customerId,
            name: so.customerName || "Customer",
            phone: so.customerPhone || "",
            type: "B2C",
            source: "Auto-created from SO seed",
          },
        });
      }

      // Ensure SKU exists
      const skuExists = await prisma.sku.findUnique({ where: { id: so.skuId || "UNKNOWN" } });
      if (!skuExists) continue; // Skip SOs with invalid SKUs

      await prisma.salesOrder.upsert({
        where: { id: so.id },
        update: {},
        create: {
          id: so.id,
          orderDate: so.orderDate || "",
          expectedDeliveryDate: so.expectedDeliveryDate || "",
          customerId,
          customerName: so.customerName || "",
          customerPhone: so.customerPhone || "",
          customerEmail: so.customerEmail || "",
          customerGst: so.customerGst || "",
          customerAddress: so.customerAddress || "",
          customerCity: so.customerCity || "",
          customerPincode: so.customerPincode || "",
          customerState: so.customerState || "",
          source: so.source || "",
          deliveryMode: so.deliveryMode || "",
          skuId: so.skuId,
          quantity: Number(so.quantity || 1),
          salePrice: Math.round(Number(so.salePrice || 0)),
          discount: Math.round(Number(so.discount || 0)),
          advanceMode: so.advanceMode || "",
          advanceAmount: Math.round(Number(so.advanceAmount || 0)),
          specialInstructions: so.specialInstructions || "",
          clientNote: so.clientNote || "",
          monogram: so.monogram || "",
          firstCall: so.firstCall || "Pending",
          secondCall: so.secondCall || "Pending",
          qualityCheck: so.qualityCheck || "Pending",
          dispatchApproval: so.dispatchApproval || "Pending",
          deliveryStatus: so.deliveryStatus || "Not Dispatched",
          status: (so.status || "Vendor Selection Pending").replace(/Fab(?:rication)?/gi, "JW"),
          clientPoNo: so.clientPoNo || null,
          clientOrderRef: so.clientOrderRef || null,
          clientCustomerName: so.clientCustomerName || null,
        },
      });
    }
    console.log(`  ✓ ${salesOrders.length} sales orders seeded\n`);
  }

  // ── 6. Seed purchase orders ─────────────────────────────
  const purchaseOrders = SEED.purchaseOrders || [];
  if (purchaseOrders.length) {
    console.log(`  Seeding ${purchaseOrders.length} purchase orders...`);
    for (const po of purchaseOrders) {
      const soExists = await prisma.salesOrder.findUnique({ where: { id: po.soId || "UNKNOWN" } });
      const skuExists = await prisma.sku.findUnique({ where: { id: po.skuId || "UNKNOWN" } });
      if (!soExists || !skuExists) continue;

      const stage = String(po.stage || "WIP").toUpperCase().replace(/FAB(RICATION)?/gi, "JW");

      // Validate vendor exists — use null if missing or not in DB
      let vendorId = null;
      if (po.vendorId) {
        const vendorExists = await prisma.vendor.findUnique({ where: { id: po.vendorId } });
        if (vendorExists) vendorId = po.vendorId;
      }

      await prisma.purchaseOrder.upsert({
        where: { id: po.id },
        update: {},
        create: {
          id: po.id,
          stage: stage === "WIP" ? "WIP" : "JW",
          soId: po.soId,
          skuId: po.skuId,
          quantity: Number(po.quantity || 1),
          vendorId,
          poDate: po.poDate || "",
          expectedReadyDate: po.expectedReadyDate || "",
          status: (po.status || "Vendor Pending").replace(/Fab(?:rication)?/gi, "JW"),
          autoCreated: Boolean(po.autoCreated),
          whatsappMessageId: po.whatsappMessageId || "",
          clientPoNo: po.clientPoNo || null,
          clientOrderRef: po.clientOrderRef || null,
          clientCustomerName: po.clientCustomerName || null,
        },
      });
    }
    console.log(`  ✓ ${purchaseOrders.length} purchase orders seeded\n`);
  }

  // ── 7. Seed ledger entries ──────────────────────────────
  const ledger = SEED.ledger || [];
  if (ledger.length) {
    console.log(`  Seeding ${ledger.length} ledger entries...`);
    for (const entry of ledger) {
      await prisma.ledgerEntry.upsert({
        where: { id: entry.id },
        update: {},
        create: {
          id: entry.id,
          date: entry.date || "",
          type: entry.type || "",
          ref: entry.ref || "",
          party: entry.party || "",
          amount: Math.round(Number(entry.amount || 0)),
          status: entry.status || "Open",
        },
      });
    }
    console.log(`  ✓ ${ledger.length} ledger entries seeded\n`);
  }

  console.log("🌱 Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("✗ Seed failed:", e.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
