// Only paying teams grow. Returns what stops this team from growing, or null.
export function refusalToGrow(subscriptionActive: boolean) {
    if (!subscriptionActive) return "subscription_lapsed";
    return null;
}
