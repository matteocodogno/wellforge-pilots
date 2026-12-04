import { config } from '@/config'
import { CartBadge } from '@/features/cart/CartBadge'

// App shell: app name + cart control. Deliberately no navigation (spec AC-3.1).
export const Header = () => {
  return (
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span>{config.appName}</span>
      <CartBadge />
    </header>
  )
}
