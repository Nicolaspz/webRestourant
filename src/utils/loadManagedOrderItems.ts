/** Load every order in a table group; fail instead of showing an incomplete list. */
export async function loadManagedOrderItems<T>(orderIds: string[], load: (id: string) => Promise<T[] | { items: T[] }>): Promise<(T & { sourceOrderId: string })[]> {
    const batches = await Promise.all([...new Set(orderIds)].map(async id => {
        const data = await load(id);
        const items = Array.isArray(data) ? data : data.items;
        return items.map(item => ({ ...item, sourceOrderId: id }));
    }));
    return batches.flat();
}
