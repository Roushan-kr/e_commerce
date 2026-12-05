# E-Commerce Design Language & UI Standards

**Location:** `apps/web/DESIGN_SYSTEM.md`  
**Implementation source:** `apps/web/src/app/globals.css`

This document defines the shared visual language, component standards, layout rules, and interaction patterns for the multi-tenant e-commerce platform.

All frontend development must follow these standards unless a page has a documented reason to use a different pattern.

The objective is to create a polished, consistent, responsive product experience across the marketplace, merchant workspace, and platform administration.

---

# 1. Design Philosophy

The platform has three distinct user experiences. They share a common design system but must not look like identical applications.

## 1.1 Public Marketplace — Commerce First
**Design inspiration:** Flipkart, Amazon, modern retail storefronts.
- **Priorities:** Product discovery, search & navigation, clear product imagery, pricing & discount visibility, trust & purchase confidence, simple cart & checkout, mobile-first shopping.

## 1.2 Merchant Dashboard — SaaS Workspace
**Design inspiration:** Shopify Admin, Stripe Dashboard.
- **Priorities:** Business operations, sales & order visibility, product & inventory management, shipping & fulfillment, financial clarity, fast access to frequent actions.

## 1.3 Platform Administration — Operations Console
**Design inspiration:** Stripe Dashboard, Linear, Vercel.
- **Priorities:** Marketplace-wide visibility, merchant management, financial operations, risk & compliance, operational monitoring, administrative control.

**Important:** Do not force the marketplace's shopping-oriented layout onto administrative dashboards. Shared tokens do not mean identical page layouts.

---

# 2. Design Tokens and Color System

Use CSS variables in `apps/web/src/app/globals.css` as the single source of truth. Do not hardcode colors independently across components.

## 2.1 Light Theme

| Token | Value | Purpose |
|---|---|---|
| Background | `#f1f3f6` | Application canvas |
| Card | `#ffffff` | Cards and primary surfaces |
| Popover | `#ffffff` | Menus and floating surfaces |
| Primary | `#2874f0` | Primary actions and links |
| Foreground | `#212121` | Primary text |
| Muted | `#f5f6f8` | Secondary surfaces |
| Muted foreground | `#737373` | Metadata and secondary text |
| Border | `#e0e0e0` | Dividers and outlines |
| Input | `#e0e0e0` | Input borders |
| Ring | `#2874f0` | Focus indicators |
| Success | `#388e3c` | Successful operations |
| Warning | `#ff9f00` | Pending or attention required |
| Destructive | `#d32f2f` | Errors and dangerous actions |
| Info | `#2874f0` | Informational states |

## 2.2 Dark Theme

| Token | Value |
|---|---|
| Background | `#111318` |
| Card | `#191d24` |
| Popover | `#202630` |
| Foreground | `#f3f4f6` |
| Muted | `#252b35` |
| Muted foreground | `#a1a8b3` |
| Border | `#303744` |
| Input | `#303744` |
| Primary | `#4b91ff` |

## 2.3 Theme Behavior & Merchant Branding
- Use `.dark` class strategy (`@custom-variant dark (&:where(.dark, .dark *));`) so OS preferences never override the selected theme.
- Merchant branding is scoped strictly to storefronts and must never override platform administration or semantic status colors.

---

# 3. Typography, Spacing, Radius & Elevation
- **Font:** Inter; use `tabular-nums` for prices, quantities, and financial values.
- **Radius:** `8px` cards/dropdowns, `12px` dialogs, `6px` buttons/inputs, `9999px` status badges.
- **Elevation:** Prefer `1px` borders and surface contrast over heavy shadows.

---

# 4. Component & Financial UI Standards
- Use **shadcn/ui** + **Lucide React** + **Sonner**.
- Use `StatusBadge` with readable text (never color alone).
- Store and calculate all monetary values in **integer paise**; format with a single shared `formatPaise(paise)` utility (`en-IN`, `₹`).
- Never label gross order value as merchant revenue; separate gross sales, discounts, shipping, GST, refunds, platform commission, TCS, TDS, merchant payable, and net settlement.
