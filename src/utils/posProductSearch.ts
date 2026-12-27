type SearchProduct = {name:string;description?:string;orderCount?:number;Category?:{name:string}|null};
const normalize = (value:string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt').trim();
export const comparePopularProducts = (a:SearchProduct,b:SearchProduct) => (b.orderCount || 0)-(a.orderCount || 0) || a.name.localeCompare(b.name,'pt');
export function filterPosProducts<T extends SearchProduct>(products:T[], search:string, category:string):T[] {
 const query=normalize(search);
 return products.filter(product=>query ? normalize(product.name+' '+(product.description || '')+' '+(product.Category?.name || '')).includes(query) : category==='Todas'||(product.Category?.name || 'Sem categoria')===category).sort(comparePopularProducts);
}
export function popularCategories(products:SearchProduct[]):string[] {
 const counts=new Map<string,number>();
 for(const product of products){const name=product.Category?.name || 'Sem categoria';counts.set(name,(counts.get(name)||0)+(product.orderCount||0));}
 return ['Todas',...[...counts.keys()].sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0)||a.localeCompare(b,'pt'))];
}
