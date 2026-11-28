import {WorkflowEntrypoint} from "cloudflare:workers";
import worker,{Drop} from "./index.mjs";
import {performMaintenance} from "./maintenance.mjs";
export {Drop};
export class OperationsWorkflow extends WorkflowEntrypoint {
 async run(event,step){return step.do("bounded maintenance reconciliation", {retries:{limit:2,delay:"1 minute",backoff:"constant"},timeout:"2 minutes"},()=>performMaintenance(this.env,event.payload.bucket));}
}
export default worker;
