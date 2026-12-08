# L2B: Operations system for small manufacturers

L2B is the first version of an operations system for manufacturers that make goods through outside vendors:
one vendor makes the piece, another does job work, and finished stock is split across many customer orders.
It was built with our design partner, LoveToBag, a bag and garment manufacturer, to replace order tracking in Excel.

## What this version covers

- **Sales orders and customers** (B2B and retail), with cancellations handled as requests
- **Purchase orders** through their stages, work in progress and job work, with receipts against each PO
- **Vendors** with a rate per SKU, and a vendor ledger
- **SKU catalogue**, barcodes, invoices, POS invoices and payments
- **Matching spare stock** between orders
- **WhatsApp messages** linked to customers
- **Roles:** Admin, Operations, Finance, Viewer

## Built with

Node.js 20, Express, Prisma, PostgreSQL, Docker.

## Running it

1. `npm install`
2. Set `DATABASE_URL` to a PostgreSQL database
3. `npx prisma db push`
4. `npm start`

## What came next

This repository is the early version. The current platform is developed privately and goes further:
it serves many businesses, each with its data kept apart by the database itself, and has a flexible
catalogue and line sheets, vendor import from Excel, and sales orders with tax and approval rules,
all covered by automated tests. It is being extended to track every piece from customer order to
dispatch, through purchase orders, QC, job work, corrections and inventory.
