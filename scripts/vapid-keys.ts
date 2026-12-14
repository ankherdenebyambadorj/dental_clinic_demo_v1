import { generateVapidKeys } from '../server/integrations/webpush';

// Prints a new VAPID key pair for web push. Put both in the server environment, never in Git.
const keys = generateVapidKeys();
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}`);
