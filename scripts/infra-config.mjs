// Generates an opt-in config only; never provisions or deploys resources.
import {readFile,writeFile} from "node:fs/promises";
if(process.env.CONFIRM_WORKERS_FREE!=="yes")throw Error("Verify Workers Free in the dashboard, then set CONFIRM_WORKERS_FREE=yes.");
const config=JSON.parse(await readFile("wrangler.jsonc","utf8"));
const id=(name)=>{const v=process.env[name];if(v&&!(name==="OPERATIONS_KV_ID"?/^[a-f0-9]{32}$/i:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i).test(v))throw Error("Invalid resource ID: "+name);return v;};
const kv=id("OPERATIONS_KV_ID"),db=id("OPERATIONS_D1_ID");
if(kv)config.kv_namespaces=[{binding:"OPERATIONS_KV",id:kv}];
if(db)config.d1_databases=[{binding:"OPERATIONS_DB",database_name:"zerodrop-operations",database_id:db,migrations_dir:"ops/d1"}];
if(process.env.ENABLE_ANALYTICS_ENGINE==="yes")config.analytics_engine_datasets=[{binding:"OPERATIONS_ANALYTICS",dataset:"zerodrop_operations"}];
const mode=process.env.MAINTENANCE_DISPATCH||"direct";
if(mode==="queue"){config.queues={producers:[{binding:"OPERATIONS_QUEUE",queue:"zerodrop-maintenance"}],consumers:[{queue:"zerodrop-maintenance",max_batch_size:1,max_batch_timeout:5,max_retries:2,max_concurrency:1}]};}
else if(mode==="workflow"){config.main="worker/workflow-entry.mjs";config.workflows=[{binding:"OPERATIONS_WORKFLOW",name:"zerodrop-maintenance",class_name:"OperationsWorkflow"}];}
else if(mode!=="direct")throw Error("Unknown dispatch mode");
await writeFile("wrangler.infrastructure.jsonc",JSON.stringify(config,null,2)+"\n",{flag:"wx"});
console.log("Generated opt-in config; no resources provisioned or deployed.");
