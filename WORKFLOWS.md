# Slyn — Application Purpose & Workflows

**Slyn** is an internal **inventory management, multi-channel sales/consignment logging, and GST financial/invoicing application** built for an apparel business (**SLYN**, Navi Mumbai, Maharashtra). It centralizes product catalog control, size-level stock tracking, channel-based order recording, revenue reporting, and printable A4 tax invoices into a single authenticated web portal.

---

## 1. Business Purpose & Core Capabilities

| Domain | Purpose in Business Operations | Implementation Status |
| :--- | :--- | :--- |
| **Access Control** | Restricts ERP operations to authorized admin email accounts. | Active (NextAuth Credentials + Middleware) |
| **Product & Variant Catalog** | Tracks apparel products (`SKU`, color, print name, sales channel, base price, multi-image gallery) and per-size inventory/pricing (`S`, `M`, `L`, `XL`, etc.). | Active (Prisma + PostgreSQL + Supabase Storage) |
| **Inventory Synchronization** | Provides single-item and bulk catalog sync triggers for external marketplaces (Flipkart & Meesho). | UI Simulated (toast notifications; external APIs not yet connected) |
| **Consignment & Sale Logging** | Guided conversational assistant for recording multi-item orders across `ONLINE_RETAIL`, `OFFLINE_RETAIL`, and `WHOLESALE`. | Active (with noted edge cases in §6) |
| **Financial Overview & Ledger** | Real-time revenue and unit-volume metrics with searchable, channel-filterable order history. | Active |
| **GST Tax Invoicing** | Generates printable A4 GST invoices with 5% tax split (`2.5% CGST` + `2.5% SGST`), Indian numbering words, and bank/payment terms. | Active |

---

## 2. System Architecture & Data Model

### Tech Stack
- **Frontend / Server**: Next.js 14 (App Router, Server Components, Server Actions), React 18, Tailwind CSS
- **Authentication**: NextAuth.js (`CredentialsProvider` with JWT sessions)
- **Database & ORM**: PostgreSQL (hosted on Supabase) accessed via Prisma Client (`lib/prisma.ts`)
- **Media Storage**: Supabase Storage (`product-images` bucket via `lib/supabase.ts`)

### Core Database Entities (`prisma/schema.prisma`)
- **`Product`**: Core catalog item (`id`, `sku`, `name`, `description`, `category`, `salesCategory` [`ONLINE_RETAIL` | `OFFLINE_RETAIL` | `WHOLESALE`], `color`, `printName`, `imageUrl`, `basePrice`).
- **`ProductVariant`**: Size-level inventory and optional price override (`id`, `productId`, `size`, `stock`, `price`). Unique per `(productId, size)`.
- **`ProductImage`**: Multi-photo gallery records (`id`, `productId`, `url`, `isPrimary`).
- **`Order`**: Financial transaction record (`id`, `channel`, `subTotal`, `discount`, `taxRate` [default `5.0%`], `taxAmount`, `totalAmount`, `receivedAmount`, `balance`, `customerDetails`, `orderDate`).
- **`OrderItem`**: Line items linked to an order and product (`id`, `orderId`, `productId`, `hsnSac`, `quantity`, `unit` [default `"Pcs"`], `pricePerUnit`, `totalPrice`).
- **`Invoice`**: One-to-one invoice record per order (`id`, `orderId`, `invoiceNumber`, `issuedAt`).
- **`Customer`**: Customer contact schema (`id`, `name`, `email`, `phone`, `address`) defined for customer records.

---

## 3. End-to-End Workflows

```mermaid
flowchart TD
    A["Admin visits /"] --> B{"Authenticated?"}
    B -- No --> C["Redirect to /login"]
    C --> D["Validate ADMIN_EMAILS & ADMIN_PASSWORD"]
    D -- Valid --> E["Load Dashboard (app/page.tsx)"]
    B -- Yes --> E

    E --> F["Product Catalog View"]
    E --> G["Collapsible Chatbot Assistant"]
    E --> H["Financials / Orders Ledger"]

    G --> G1["Add New Product"]
    G --> G2["Log Consignment / Sale"]
    G --> G3["Switch View (Catalog / Financials / Orders)"]

    G1 --> DB1["Upload images to Supabase Storage + Create Product & Variants"]
    F --> F1["Inline Stock Update / Edit Product / Manage Photos"]
    F --> F2["Sync Item / Sync All (Flipkart & Meesho Toast)"]

    G2 --> O1["Select Channel & Customer -> Build Cart -> Review 5% GST -> Create Order & Invoice"]
    O1 --> INV["Printable A4 GST Invoice (/invoice/[id])"]
    H --> INV
```

---

### Workflow 1: Admin Authentication & Route Protection
**Files:** `middleware.ts`, `app/api/auth/[...nextauth]/route.ts`, `app/login/page.tsx`
1. `middleware.ts` intercepts all routes except `/api/auth/*`, `/login`, static Next.js assets, and `favicon.ico`.
2. Unauthenticated users are redirected to `/login`, which renders the Admin Login form.
3. On submission, NextAuth's `CredentialsProvider` normalizes the email to lowercase and checks:
   - Email is included in `process.env.ADMIN_EMAILS` (comma-separated list).
   - Password matches `process.env.ADMIN_PASSWORD`.
4. Valid logins receive a JWT session cookie and redirect to `/`.

---

### Workflow 2: Dashboard Initialization & Navigation Hub
**Files:** `app/page.tsx`, `components/Dashboard.tsx`
1. `app/page.tsx` (`revalidate = 0`) fetches all `Product` records (with `variants` and `images`, sorted alphabetically by `name`) and all `Order` records (with `invoice` and `items.product`, sorted newest-first by `orderDate`).
2. `Dashboard` defaults to the **Product Catalog** view and displays the top pill button: **`✦ What could I help you with today?`**.
3. Clicking the pill expands the **Chatbot Assistant** (`ChatbotInput`), offering five actions:
   - **Log a Consignment / Sale**
   - **Add a New Product Catalog Entry**
   - **View Product Catalog**
   - **View Financials**
   - **View Orders**

---

### Workflow 3: New Product Onboarding & Media Upload
**Files:** `components/ChatbotInput.tsx` (`ADD_PRODUCT` flow), `lib/supabase.ts`, `app/actions.ts` (`createProduct`)
1. From the Chatbot menu, the staff member chooses **Add a New Product Catalog Entry**.
2. They enter product details (`name`, `description`, `sku`, `category`, `color`, `printName`, `basePrice`), upload one or more product images, and define size variants (`size`, `quantity`, optional size-specific `price`).
3. On submit (`handleAddProduct`):
   - Each image file is uploaded client-side to the Supabase Storage `product-images` bucket via `uploadProductImage()`, returning public URLs.
   - `createProduct()` inserts the `Product` record, nested `ProductVariant` rows (defaulting variant price to `basePrice` if omitted), and `ProductImage` rows (setting the first image as `isPrimary: true` and `Product.imageUrl`).
   - Next.js revalidates `/` and switches the dashboard to `CATALOG`.

---

### Workflow 4: Catalog Browsing, Editing, Photo Management & Stock Control
**Files:** `components/ProductCatalog.tsx`, `app/actions.ts` (`updateProductStock`, `updateProduct`, `addProductImageRecord`, `deleteProductImageRecord`)
1. **Filtering & Search**:
   - Channel tabs filter products by `salesCategory`: `All Products`, `ONLINE_RETAIL`, `OFFLINE_RETAIL`, or `WHOLESALE`.
   - Search bar filters across `name`, `description`, `color`, `printName`, `category`, and `sku`.
2. **Inline Stock Adjustment**:
   - Each variant card displays its `size`, `price`, and `Qty` (highlighted emerald when `stock > 10`, rose when `stock <= 10`).
   - Clicking `Qty` opens an inline numeric editor; saving invokes `updateProductStock(variantId, newStock)` and revalidates `/`.
3. **Full Catalog Item Editing & Photo Gallery**:
   - Clicking `✎ Edit` opens an inline editor for `name`, `description`, `sku`, `category`, `salesCategory`, `color`, `printName`, and `basePrice` (`updateProduct`).
   - Inside the edit panel, staff can upload additional photos (`uploadProductImage` + `addProductImageRecord`) or remove existing ones (`deleteProductImageRecord`).

---

### Workflow 5: Marketplace Inventory Synchronization
**Files:** `components/ProductCatalog.tsx` (`handleSync`, `handleSyncAll`)
1. Staff can click **`Sync Item`** on any individual product card or **`Sync All ⟳`** in the catalog header (scoped to the currently filtered product list).
2. Currently, both actions trigger informational toast confirmations indicating sync to **Flipkart** and **Meesho** catalogs.

---

### Workflow 6: Logging a Consignment / Sale
**Files:** `components/ChatbotInput.tsx` (`SALE` flow), `app/actions.ts` (`createMultiItemOrder`)
1. **Step 1 — Channel Selection**: Staff chooses `ONLINE_RETAIL`, `OFFLINE_RETAIL`, or `WHOLESALE`.
2. **Step 2 — Customer / Consignee**: Staff enters Customer Name (required) plus optional Email, Phone, and Address.
3. **Step 3–5 — Building the Cart**:
   - **Select Existing Product (Step 5)**: Filter by `salesCategory` (`ALL`, `ONLINE_RETAIL`, `OFFLINE_RETAIL`, `WHOLESALE`) and search by name/print/color/SKU. Selecting a product lets staff reassign its `salesCategory` inline if needed, then pick a size variant, quantity, and unit price (`variant.price || product.basePrice`) to add to the cart.
   - **Add New Product (Step 4)**: UI form for entering a new product directly into the cart during a sale *(see §6 for current persistence caveat)*.
4. **Step 6 — Consignment Summary & GST Preview**:
   - Displays Channel, Customer, Line Count, `Sub Total`, `CGST (2.5%)`, `SGST (2.5%)`, and rounded `Final Total`.
5. **Step 7 — Order Persistence & Invoice Link**:
   - `handleCreateOrder()` calls `createMultiItemOrder()`, which executes a `prisma.$transaction`:
     - Calculates `subTotal`, `discount` (`0`), `taxRate` (`5.0%`), `taxAmount`, rounded `totalAmount`, and `balance` (`totalAmount - receivedAmount`).
     - Inserts the `Order` and nested `OrderItem` records.
     - Generates a unique `Invoice` record (`INV-<timestamp>-<random>`).
   - Displays confirmation with a **`Print Invoice`** button opening `/invoice/[orderId]` in a new tab.

---

### Workflow 7: Financial Overview & Order Ledger
**Files:** `components/LedgerTable.tsx`, `app/actions.ts` (`fetchLedger`)
1. **Financials Mode (`activeView === 'FINANCIALS'`)**:
   - Renders a summary banner calculating **Items Sold** and **Total Revenue (₹)** in real time across the currently filtered orders.
2. **Orders Mode (`activeView === 'ORDERS'`)**:
   - Displays the **Order History** ledger table (`Date`, `Channel`, `Items & Details`, `Customer`, `Order Total`, `Invoice`).
3. **Filtering & Search**:
   - Filter by channel (`ALL`, `ONLINE_RETAIL`, `OFFLINE_RETAIL`, `WHOLESALE`).
   - Search across customer name, invoice number, product name, and print name.
   - Click **`View`** in the Invoice column to open `/invoice/[orderId]`.

---

### Workflow 8: Printable A4 GST Tax Invoice Generation
**Files:** `app/invoice/[id]/page.tsx`, `lib/numberToWords.ts`, `components/PrintButton.tsx`
1. Navigating to `/invoice/[id]` queries the `Order`, its `Invoice`, and `OrderItem`s with `Product` details (returning 404 if not found).
2. Renders a print-formatted A4 layout (`@page { size: A4; margin: 10mm; }`) containing:
   - Seller header (**SLYN**, Navi Mumbai address, contact info, and GSTIN `27CAVPH8597Q1Z6`).
   - `Bill To` (`customerDetails` or `Cash Customer`), `Invoice No`, `Date`, and `Place of Supply: Maharashtra`.
   - Line-item table (`#`, `Item Name`, `HSN/SAC`, `Quantity`, `Unit`, `Price/Unit`, `Amount`).
   - Split GST breakdown (`CGST 2.5%` and `SGST 2.5%`), `Sub Total`, `Discount`, `Round off`, `Total`, `Received`, `Balance`, and `You Saved`.
   - **Invoice Amount In Words** formatted in Indian currency units (`Crore`, `Lakh`, `Thousand`, `Hundred`, `Rupees only`) via `numberToWords()`.
   - **Bank Details** (`ABHYUDAYA BANK`), **Terms and Conditions**, and **Authorized Signatory** footer.

---

## 4. Environment & Configuration Summary

The application relies on `.env` variables for runtime operation:
- `DATABASE_URL` / `DIRECT_URL`: PostgreSQL connection strings (Supabase pooler port `6543` for app queries, session port `5432` for Prisma migrations/introspection).
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Used by `lib/supabase.ts` to upload and serve product photos from the `product-images` storage bucket.
- `NEXTAUTH_URL` / `NEXTAUTH_SECRET`: Session signing and URL configuration for NextAuth.
- `ADMIN_EMAILS` / `ADMIN_PASSWORD`: Whitelisted admin emails and shared login password.

---

## 5. NPM Scripts & Utilities (`package.json`)

- `npm run dev` — Start local Next.js development server.
- `npm run build` / `npm run start` — Production build and server start.
- `npm run db:push` — Push `prisma/schema.prisma` changes to the database.
- `npm run db:seed` — Populate sample customers, 3 starter products (`S/M/L/XL` variants), and sample orders/invoices (`prisma/seed.ts`).
- `npm test` — Run Vitest suite (`__tests__/db-connection.test.ts` checks Prisma connectivity).

---

## 6. Known Implementation Gaps & Technical Notes

When onboarding staff or planning next development milestones, note the following behaviors observed in the current codebase:

1. **Marketplace Sync Is Simulated**: `Sync Item` and `Sync All` in `components/ProductCatalog.tsx` only display informational toast notifications; no Flipkart or Meesho API integration is implemented yet.
2. **Orders Do Not Auto-Decrement Variant Stock**: `createMultiItemOrder` in `app/actions.ts` creates `Order`, `OrderItem`, and `Invoice` records, but does not subtract sold quantities from `ProductVariant.stock` (note that `OrderItem` links to `productId` rather than `productVariantId`). Stock updates currently rely on manual inline edits in `ProductCatalog`.
3. **In-Sale New Product Cart Items**: In `ChatbotInput.tsx`, Step 4 allows adding an `isNew: true` item to the cart, but `handleCreateOrder` maps cart items using `item.productId`. New products should be added via the standalone **Add a New Product Catalog Entry** workflow before logging a sale for them.
4. **Customer Metadata**: Step 2 of the sale flow collects `email`, `phone`, and `address` in UI state, and a `Customer` model exists in `prisma/schema.prisma`, but `handleCreateOrder` currently submits only `customerDetails.name` to `Order.customerDetails`.
5. **Payment & Discount Inputs**: `createMultiItemOrder` supports `receivedAmount` (defaulting to `0`), while the UI currently submits orders without a payment-received or discount input, so `discount` defaults to `0` and `balance` equals `totalAmount`.
