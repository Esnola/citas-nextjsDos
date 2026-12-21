import "server-only";
import { env } from "../env";
export function transportConfig(){
 const e=env();
 return {enabled:e.NOTIFICATIONS_ENABLED,testPhoneAllowlist:e.TEST_PHONE_ALLOWLIST,appUrl:e.AUTH_URL,
  wawp:{instanceId:e.WAWP_INSTANCE_ID,accessToken:e.WAWP_ACCESS_TOKEN,webhookSecret:e.WAWP_WEBHOOK_SECRET}};
}
