# Provisional Product Defaults

There is no hotel client yet, so these defaults guide the first version of the product. They are working assumptions, not promises that every hotel will use the same rules. Keep hotel-specific settings configurable where practical, and revisit these defaults with the first client before treating them as requirements.

| Topic | Provisional default | Revisit when |
|---|---|---|
| Staff access | Each staff account belongs to one department and can access that department's operational records. Admins can access all departments. | A client needs shared-services access or a different organizational structure. |
| Roles and approvals | Staff capture records. Approval is limited to authorized reviewers, and a person cannot approve their own record. Admins manage accounts and system settings. | A client defines who reviews each department's records and which actions each role needs. |
| Corrections and history | Archive or void operational and financial records with a required reason. Keep them out of normal lists and retain the audit history; reserve permanent deletion for safe configuration data and admin-only cases. | A client has retention, privacy, or correction requirements that change the lifecycle. |
| Department expenses | Record category, department, date, amount, and an optional receipt reference. Use shared expense categories. | A client needs extra fields, approval steps, or expense categories. |
| Profit reporting | Defer profit calculations until income and costs are captured consistently. Show clearly labeled department totals in the meantime. | A client defines which income and costs count and the reporting periods they need. |
| Gym subscriptions | A plan has a duration and price. Start with payment in full; do not automate installments or renewal yet. | A client confirms installment, renewal, or plan-duration requirements. |
| Bar quantities | Track quantities in a clearly defined stock unit for each product. Do not apply a pack multiplier until pack sizes and conversion rules are defined. | A client explains how stock is purchased, stored, and sold. |
| Late checkout | Do not apply charges by default. Keep the feature configurable and require an admin to set the grace period and pricing rule before enabling it. | A client agrees on grace period, rate, rounding, and any charge limit. |
| Currency | Make the three-letter currency code a hotel setting and use it throughout the UI. Changing the code changes display only; it does not convert stored amounts. | A client confirms the currency and any display or rounding requirements. |
| Dashboard | Show department totals to department staff and lodge-wide summaries to admins. | A client clarifies which roles need which operational or financial summaries. |
| Multi-hotel support | Defer tenant separation while focusing on the first hotel's workflows. Avoid hard-coding hotel-specific settings so multi-hotel support can be designed later. | The product is ready to onboard a second hotel. |

These defaults are starting points for product development. Confirm them with the first client and update the system and this document when actual operating requirements are known.
