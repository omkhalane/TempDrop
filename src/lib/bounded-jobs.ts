// Runs bounded work in input order. On the first error stop scheduling, wait for in-flight tasks, then reject.
export async function boundedMap<T,R>(items:readonly T[],concurrency:number,run:(item:T,index:number)=>Promise<R>):Promise<R[]>{
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>2||items.length>30)throw Error("Invalid queue bounds");
 const results=new Array<R>(items.length);let next=0,failed=false,error:unknown;
 const worker=async()=>{while(!failed&&next<items.length){const i=next++;try{results[i]=await run(items[i],i);}catch(e){if(!failed){failed=true;error=e;}}}};
 await Promise.all(Array.from({length:Math.min(concurrency,items.length)},worker));if(failed)throw error;return results;
}
