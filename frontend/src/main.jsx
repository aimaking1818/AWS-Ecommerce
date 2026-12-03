import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { Layout, Protected } from './components/layout'
import { StoreProvider } from './context/store'
import { Catalogue, Home, Product } from './pages/shop'
import { Auth, Cart, Checkout, Order, Orders, Profile } from './pages/customer'
import { AdminLayout, AdminOrders, Dashboard, Inventory, ProductsAdmin } from './pages/admin'
import './style.css'

createRoot(document.getElementById('root')).render(
  <BrowserRouter><StoreProvider><Routes><Route element={<Layout/>}>
    <Route index element={<Home/>}/>
    <Route path="products" element={<Catalogue/>}/>
    <Route path="products/:id" element={<Product/>}/>
    <Route path="login" element={<Auth key="login"/>}/>
    <Route path="register" element={<Auth key="register" register/>}/>
    <Route element={<Protected/>}>
      <Route path="profile" element={<Profile/>}/>
      <Route path="cart" element={<Cart/>}/>
      <Route path="checkout" element={<Checkout/>}/>
      <Route path="orders" element={<Orders/>}/>
      <Route path="orders/:id" element={<Order/>}/>
    </Route>
    <Route element={<Protected admin/>}>
      <Route path="admin" element={<AdminLayout/>}>
        <Route index element={<Dashboard/>}/>
        <Route path="products" element={<ProductsAdmin/>}/>
        <Route path="inventory" element={<Inventory/>}/>
        <Route path="orders" element={<AdminOrders/>}/>
      </Route>
    </Route>
    <Route path="*" element={<section className="container page"><h1>Page not found</h1><Link to="/">Back to store</Link></section>}/>
  </Route></Routes></StoreProvider></BrowserRouter>
)
