import { HttpTransport, InfoClient } from '@nktkas/hyperliquid'

const transport = new HttpTransport({ isTestnet: true })
const info = new InfoClient({ transport })

console.log('InfoClient keys:', Object.keys(info))
console.log('InfoClient prototype:', Object.getPrototypeOf(info))
console.log('InfoClient constructor:', info.constructor.name)

// Try to access perpetuals
console.log('Has perpetuals property:', 'perpetuals' in info)
console.log('Type of perpetuals:', typeof (info as unknown as { perpetuals: unknown }).perpetuals)
