import { layout, route } from "@react-router/dev/routes";
import { flatRoutes } from "@react-router/fs-routes";

// export default flatRoutes();

export default [
    ...(await flatRoutes()),

    layout("./modules/billing/routes/index.jsx", [
        route("app/plan-and-pricing", "./modules/billing/routes/billing.jsx"),
        route("app/plan-and-pricing/active", "./modules/billing/routes/active-plan.jsx"),
        route("app/plan-and-pricing/cancel", "./modules/billing/routes/cancel.jsx"),
        route("app/plan-and-pricing/return", "./modules/billing/routes/return.jsx"),
        route("app/plan-and-pricing/one-time/:planId", "./modules/billing/routes/one-time.$planId.jsx"),
        route("app/plan-and-pricing/recurring/:planId", "./modules/billing/routes/recurring.$planId.jsx"),
        route("app/plan-and-pricing/usage/:planId", "./modules/billing/routes/usage.$planId.jsx"),
        route("app/plan-and-pricing/hybrid/:planId", "./modules/billing/routes/hybrid.$planId.jsx"),
    ]),

    layout("./modules/billing/dashboard-routes/index.jsx", [
        route("billing-dashboard", "./modules/billing/dashboard-routes/dashboard.jsx"),
        route("billing-dashboard/discounts", "./modules/billing/dashboard-routes/discounts.jsx"),
        route("billing-dashboard/coupons", "./modules/billing/dashboard-routes/coupons.jsx"),
        route("billing-dashboard/config", "./modules/billing/dashboard-routes/config.jsx"),
        route("billing-dashboard/user-role", "./modules/billing/dashboard-routes/user-role.jsx"),
        route("billing-dashboard/shop-list", "./modules/billing/dashboard-routes/shop-list.jsx"),
        route("billing-dashboard/shop-list/:shop", "./modules/billing/dashboard-routes/shop-list.$shop.jsx"),
    ]),
];