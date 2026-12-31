import test from "node:test";
import assert from "node:assert/strict";
import { appleSubscription } from "../lib/pushTest.ts";
import * as webpush from "web-push";
import {randomBytes} from "node:crypto";

const sub = {endpoint:"https://web.push.apple.com/test",keys:{
  auth:randomBytes(16).toString("base64url"),p256dh:webpush.generateVAPIDKeys().publicKey,
}};
test("validated Apple subscription produces a signed encrypted Web Push request without sending it",()=>{
  const request = webpush.generateRequestDetails(appleSubscription(sub),"test",{
    vapidDetails:{subject:"https://example.org",...webpush.generateVAPIDKeys()},
  });
  assert.equal(request.headers["Content-Encoding"],"aes128gcm");
  assert.match(request.headers.Authorization,/^vapid /);
});
test("test server rejects unrelated targets and incomplete subscription keys",()=>{
  for(const endpoint of ["https://example.org/test","https://web.push.apple.com.example.org/test","https://web.push.apple.com@localhost/test","http://web.push.apple.com/test"])
    assert.equal(appleSubscription({...sub,endpoint}),null);
  assert.equal(appleSubscription({...sub,keys:{}}),null);
});
