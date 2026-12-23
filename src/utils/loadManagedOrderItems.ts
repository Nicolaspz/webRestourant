/** Load every order in a table group; fail instead of showing an incomplete list. */
export async function loadManagedOrderItems<T extends { id: string; sourceOrderId?: string }>(orderIds: string[], load: (id: string) => Promise<T[] | { items: T[] }>): Promise<(T & { sourceOrderId: string })[]> {
    const batches = await Promise.all([...new Set(orderIds)].map(async id => {
        const data = await load(id);
        const items = Array.isArray(data) ? data : data.items;
        return items.map(item => ({ ...item, sourceOrderId: item.sourceOrderId || id }));
    }));
    const unique = new Map<string, T & { sourceOrderId: string }>();
    for (const item of batches.flat()) {
        const id = item.id;
        unique.set(id, item);
    }
    return [...unique.values()];
}
