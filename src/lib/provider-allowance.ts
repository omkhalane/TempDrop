// Published Workers Free account reference limits, not plan detection or admission counters.
export const FREE_DAILY_REQUESTS=100_000;
export function providerAllowance(window:"Day"|"Month",month?:string,checkedAt?:number):number|null{
 if(window==="Day")return FREE_DAILY_REQUESTS;
 const stamp=typeof checkedAt==="number"&&Number.isFinite(checkedAt)?new Date(checkedAt):null;
 const reported=month??(stamp&&!Number.isNaN(stamp.getTime())?stamp.toISOString().slice(0,7):"");
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(reported))return null;
 const [year,m]=reported.split("-").map(Number);if(year<1000)return null;
 return FREE_DAILY_REQUESTS*new Date(Date.UTC(year,m,0)).getUTCDate();
}
export function providerUsage(value:number|null|undefined,cap:number|null){
 const used=typeof value==="number"&&Number.isFinite(value)&&value>=0?value:null;
 return {used,percent:used!==null&&cap!==null?used/cap*100:null,remaining:used!==null&&cap!==null?Math.max(0,cap-used):null};
}
