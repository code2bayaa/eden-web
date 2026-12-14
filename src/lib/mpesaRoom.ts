import { io } from 'socket.io-client'
// import crypto from "crypto"
/**
 * Per-payment M-PESA room on the UKO sockets relay - the scheme UKOshop uses. A random key goes to the API with the
 * STK push; the API signs it into the callback URL and the relay emits the callback only into
 * "<MerchantRequestID>$<key>", refusing unsigned posts. The callback only prompts the page: the API still asks
 * Safaricom whether the payment went through (back-end mpesa.js stkQuery) before anything is marked paid.
 */
export function newSocketKey(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Join the room and call onCallback with the stkCallback once it is relayed. Returns a function that leaves. */
export function joinMpesaRoom(socketsUrl: string | undefined, merchantRequestId: string | undefined, key: string, sig:string,
  onCallback: (data: any) => void): () => void {
  if (!socketsUrl || !merchantRequestId || !key) return () => {}
  // const hookSig = (key:string) => crypto.createHmac("sha256", import.meta.env.VITE_SOCKET_ROOM_KEY).update(key).digest("hex")
  const socket = io(socketsUrl, { transports: ['websocket', 'polling'] })
  socket.on('connect', () => socket.emit('user', {
    merchant: merchantRequestId,
    key,
    sig
  }))
  socket.on('callback', ({ data }: { data?: any } = {}) => {
    console.log(data,"callback data")
    if (data && data.MerchantRequestID === merchantRequestId) onCallback(data)
  })
  socket.on('disconnect', (reason) => {
    console.warn('Socket disconnected:', reason);
    if (reason === 'io server disconnect') {
      // The server actively disconnected, manual reconnection is needed
      socket.connect();
    }
    // Other reasons (such as transport close) Socket.IO will automatically reconnect
  });
  return () => { socket.disconnect() }
}
