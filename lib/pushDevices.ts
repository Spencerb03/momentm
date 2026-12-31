export type Device = {
  id:string;
  label:string;
  enrolled:string;
  status:"queued"|"sending"|"accepted"|"failed"|"expired"|null;
};
export type DeviceList = {publicKey:string; devices:Device[]; registered:string|null};

export const deviceKey = (user:string) => "momentm.push.device."+user;

export async function devices(token:string, action:string, params:object={}):Promise<DeviceList> {
  const response = await fetch("/api/push-test",{
    method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify({action,...params}),
  });
  if (!response.ok) {
    const errors:Record<number,string> = {
      400:"Use the installed iPhone preview to register.",
      401:"Sign in again to manage devices.",
      409:"Check the device list and try again. Up to ten devices can be registered.",
      429:"Wait one minute between tests.",
    };
    throw Error(errors[response.status] ?? "The notification server is unavailable. Try again shortly.");
  }
  return response.json();
}

export function sameKey(subscription:PushSubscription, key:Uint8Array) {
  const old = new Uint8Array(subscription.options.applicationServerKey ?? new ArrayBuffer(0));
  return old.length === key.length && old.every((b,i)=>b===key[i]);
}

export async function removeDevice(token:string,user:string,id:string) {
  const data = await devices(token,"remove",{id});
  if(localStorage.getItem(deviceKey(user))===id) {
    localStorage.removeItem(deviceKey(user));
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      const sub = await registration?.pushManager.getSubscription();
      await sub?.unsubscribe();
    } catch { /* Server revocation already succeeded. */ }
  }
  return data;
}
