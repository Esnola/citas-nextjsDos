/** Test child processes must never inherit an enabled production transport. */
export function testNotificationEnvironment(): Record<string,string> {
 return {
  NOTIFICATIONS_ENABLED:"false",
  TEST_PHONE_ALLOWLIST:"",
  WAWP_INSTANCE_ID:"",
  WAWP_ACCESS_TOKEN:"",
  WAWP_WEBHOOK_SECRET:"",
  MESSAGE_TEMPLATES_ENABLED:"false",
  CONVERSATION_REPLIES_ENABLED:"false",
  WHATSAPP_INBOUND_ENABLED:"false",
  RECIPIENT_HASH_SECRET:"",
  CRON_SECRET:"",
 };
}
