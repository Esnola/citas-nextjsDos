import { describe,it,expect,vi } from "vitest";
import { randomUUID } from "node:crypto";
import { backoff,classify } from "../src/server/services/notification-policy";
describe("Direct transport retry policy",()=>{
 it("does not infer no effect from 5xx/429/proxy_error/timeout or retryable=true",()=>{
  const base={eventId:randomUUID(),attemptId:randomUUID(),attemptNo:1,lockToken:randomUUID(),provider:"wawp" as const,outcome:"rejected" as const,retryable:true};
  for(const errorCode of ["proxy_error","timeout","http_500","http_429"])expect(classify({...base,errorCode}).state).toBe("unknown");
  expect(classify({...base,errorCode:"rate_limited_before_send",noEffect:true})).toMatchObject({state:"failed",retry:true});
  expect(classify({...base,errorCode:"invalid_access_token",noEffect:true})).toMatchObject({state:"failed",retry:false});
  expect(classify({...base,errorCode:"invalid_chat_id",noEffect:true})).toMatchObject({state:"skipped",retry:false});
  for(const [i,minutes] of [1,5,15,60].entries())expect(+backoff(i+1,new Date(0),0,()=>0)).toBe(minutes*60000);
 });
});

// Local transport gate regression; never opens a provider connection.
vi.mock("server-only",()=>({}));
describe("Closed direct transport",()=>{
 it("does not claim or connect when globally closed and no allowlist exists",async()=>{
  const {claim,dispatch}=await import("../src/server/services/notification-engine");
  const pool={connect:vi.fn(),query:vi.fn()};
  const config={enabled:false,recipientSecret:"",appUrl:"https://fixture.invalid"};
  expect(await claim(pool as never,false,[])).toEqual([]);
  await expect(dispatch(pool as never,config)).rejects.toThrow();
  expect(pool.connect).not.toHaveBeenCalled();
  expect(pool.query).not.toHaveBeenCalled();
 });
});
