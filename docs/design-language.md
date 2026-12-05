# E-Commerce Design Language (Flipkart-Inspired Standard)

All storefront, merchant dashboard, and platform admin interfaces in `apps/web` follow this standardized design system defined in `apps/web/src/app/globals.css`.

## 1. Color System
- **Page Canvas (`--background`):** `#f1f3f6` (light cool gray so white product/data cards pop cleanly)
- **Card Surface (`--card`):** `#ffffff` with `1px solid #e0e0e0` (`--border`)
- **Primary Brand (`--primary`):** `#2874f0` (Flipkart Blue — primary actions, active nav, trust links)
- **Primary Ink (`--foreground`):** `#212121` (high-contrast charcoal)
- **Muted Ink (`--muted-foreground`):** `#878787` (labels, metadata, secondary descriptions)
- **Semantic Status:**
  - **Success / In-Stock / Savings (`--success`):** `#388e3c` (green)
  - **Warning / Pending (`--warning`):** `#ff9f00` (amber)
  - **Destructive / Error (`--destructive`):** `#d32f2f` (red)
  - **Info (`--info`):** `#2874f0` (blue)

## 2. Layout & Elevation
- **Radius:** `0.5rem` (`8px`) for cards/dialogs, `0.375rem` (`6px`) for buttons/inputs, `9999px` for status pills.
- **Density:** Compact, scannable tables and 4-column KPI grids with generous `24px` (`p-6`) outer padding and `16px` (`gap-4`) card spacing.
- **Dark Mode:** Controlled strictly via `.dark` class (`@custom-variant dark (&:where(.dark, .dark *));`) so OS theme preferences never bleed into light-mode surfaces.

## 3. Component Rules
- Use `Badge` variants (`success`, `warning`, `info`, `destructive`, `outline`) via `StatusBadge` for all order, payment, merchant, and shipment states.
- Format all currency in INR (`₹`) from integer paise (`(paise / 100).toFixed(2)`).
