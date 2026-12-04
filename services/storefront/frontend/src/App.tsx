import { Header } from '@/components/Header'
import { CartProvider } from '@/features/cart/CartProvider'
import { HomePage } from '@/features/home/HomePage'

export const App = () => {
  return (
    <CartProvider>
      <Header />
      <HomePage />
    </CartProvider>
  )
}
