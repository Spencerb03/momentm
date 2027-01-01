export function handlesPush(worker: ServiceWorker) {
  return new Promise<boolean>(resolve => {
    const channel = new MessageChannel();
    function finish(ok:boolean) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    }
    const timer = setTimeout(()=>finish(false),3000);
    channel.port1.onmessage = event=>finish(event.data === "ready");
    worker.postMessage("momentm:push-ready",[channel.port2]);
  });
}
