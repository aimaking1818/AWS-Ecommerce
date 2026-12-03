import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, PackageCheck, ShoppingBag } from 'lucide-react'
import { useResource, useStore } from '../context/store'
import { Feedback } from '../components/layout'
import { money } from '../services/api'

export function Auth({ register = false }) {
  const { authenticate, user } = useStore()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to={state?.from || '/profile'} replace/>
  return <section className="container page"><form className="panel narrow form" onSubmit={async (event) => {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try { await authenticate(register ? 'register' : 'login', body); navigate(state?.from || '/profile', { replace: true }) }
    catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }}>
    <h1>{register ? 'Create account' : 'Sign in'}</h1>
    {register && <label>Name<input name="name" required maxLength={100} autoComplete="name"/></label>}
    <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email"/></label>
    <label>Password<input name="password" type="password" required minLength={register ? 10 : undefined} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'}/></label>
    {register && <small>Use at least 10 characters.</small>}
    <Feedback error={error}/>
    <button className="button" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    <Link state={state} to={register ? '/login' : '/register'}>{register ? 'Already registered? Sign in' : 'New here? Create an account'}</Link>
  </form></section>
}

export function Profile() {
  const { user, logout } = useStore()
  const navigate = useNavigate()
  return <section className="container page"><h1>My profile</h1><div className="panel form narrow">
    <div><strong>Name</strong><p>{user.name}</p></div><div><strong>Email</strong><p>{user.email}</p></div>
    <Link to="/orders">My orders</Link><button className="button secondary" onClick={() => { logout(); navigate('/') }}>Sign out</button>
  </div></section>
}

function Summary({ total, children }) {
  return <aside className="panel summary"><h2>Order summary</h2><div><span>Subtotal</span><strong>{money(total)}</strong></div>
    <div><span>Delivery</span><strong>Free</strong></div><div className="total"><span>Total</span><strong>{money(total)}</strong></div>{children}</aside>
}

export function Cart() {
  const { request, refreshCart, setNotice } = useStore()
  const { data, error, reload } = useResource('/cart')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  async function update(item, quantity) {
    setBusy(true)
    setFailure('')
    try {
      await request('/cart/' + item.id, quantity === 0 ? { method: 'DELETE' } : { method: 'PUT', body: { quantity } })
      reload()
      refreshCart().catch(() => {})
      setNotice(quantity === 0 ? 'Item removed.' : 'Bag updated.')
    } catch (error) { setFailure(error.message) } finally { setBusy(false) }
  }
  return <section className="container page"><h1>Shopping bag</h1><Feedback error={error || failure} pending={!data} retry={error ? reload : undefined}/>
    {data?.items.length === 0 && <div className="panel empty"><ShoppingBag/><p>Your shopping bag is empty.</p><Link className="button" to="/products">Shop electronics</Link></div>}
    {data?.items.length > 0 && <div className="split">
      <div className="panel list">{data.items.map((item) => <div className="cart-line" key={item.id}>
        <img src={item.image_url} alt=""/>
        <div><Link to={'/products/' + item.product_id}>{item.name}</Link><p>{money(item.price)} each</p>{(!item.is_active || item.available_quantity < item.quantity) && <p className="inline-error">Requested quantity unavailable</p>}</div>
        <div className="quantity"><button disabled={busy || item.quantity === 1} onClick={() => update(item, item.quantity - 1)} aria-label={`Decrease ${item.name} quantity`}>−</button><span>{item.quantity}</span>
          <button disabled={busy || !item.is_active || item.quantity >= Math.min(99, item.available_quantity)} onClick={() => update(item, item.quantity + 1)} aria-label={`Increase ${item.name} quantity`}>+</button></div>
        <button className="text-button" disabled={busy} onClick={() => update(item, 0)}>Remove</button>
      </div>)}</div>
      <Summary total={data.total}><Link className="button" to="/checkout">Checkout <ArrowRight size={17}/></Link></Summary>
    </div>}
  </section>
}

const addressFields = [
  ['recipient', 'Full name', 'name', 100], ['line1', 'Street address', 'address-line1', 150],
  ['city', 'City', 'address-level2', 80], ['state', 'State or territory', 'address-level1', 80], ['postalCode', 'PIN code', 'postal-code', 6]
]

export function Checkout() {
  const navigate = useNavigate()
  const { request, user, refreshCart, setNotice } = useStore()
  const { data, error, reload } = useResource('/cart')
  const storageKey = 'cloudcommerce.checkout'
  const [key, setKey] = useState(() => sessionStorage.getItem(storageKey) || crypto.randomUUID())
  const [recovering, setRecovering] = useState(() => Boolean(sessionStorage.getItem(storageKey)))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  async function submit(shippingAddress) {
    setBusy(true)
    setFailure('')
    sessionStorage.setItem(storageKey, key)
    setRecovering(true)
    try {
      const { order } = await request('/orders', { method: 'POST', idempotencyKey: key, body: shippingAddress ? { shippingAddress } : {} })
      sessionStorage.removeItem(storageKey)
      refreshCart().catch(() => {})
      setNotice('Order received.')
      navigate(`/orders/${order.id}?placed=1`, { replace: true })
    } catch (error) {
      setFailure(error.message)
      if (error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) {
        sessionStorage.removeItem(storageKey)
        setRecovering(false)
        setKey(crypto.randomUUID())
      }
    } finally { setBusy(false) }
  }
  return <section className="container page"><h1>Checkout</h1>
    <Feedback error={error || failure} pending={!data} retry={error ? reload : undefined}/>
    {recovering && !busy && <div className="panel form narrow"><p>Check whether your previous order was received before starting a new checkout.</p><button className="button secondary" onClick={() => submit()}>Check previous checkout</button></div>}
    {!data?.items.length && data && !recovering && <div className="panel empty"><p>Your bag is empty.</p><Link to="/products">Return to shop</Link></div>}
    {data?.items.length > 0 && <div className="split">
      <form className="panel form" onSubmit={(event) => {
        event.preventDefault()
        submit(Object.fromEntries(new FormData(event.currentTarget)))
      }}>
        <h2>Shipping address</h2>
        {addressFields.map(([name, label, auto, max]) => <label key={name}>{label}
          <input name={name} autoComplete={auto} maxLength={max} required defaultValue={name === 'recipient' ? user.name : ''}
            inputMode={name === 'postalCode' ? 'numeric' : undefined} pattern={name === 'postalCode' ? '[0-9]{6}' : undefined}/>
        </label>)}
        <div><h2>Payment</h2><p>Cash on delivery · demonstration only. No payment details are collected.</p></div>
        <button className="button" disabled={busy || recovering}>{busy ? 'Submitting…' : 'Place order'}</button>
      </form>
      <div><Summary total={data.total}/><div className="panel list">{data.items.map((item) => <p key={item.id}>{item.quantity} × {item.name}</p>)}</div></div>
    </div>}
  </section>
}

export function Status({ status }) {
  return <span className={'status ' + status.toLowerCase()}>{status.toLowerCase()}</span>
}

const date = (value) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export function Orders() {
  const { data, error, reload } = useResource('/orders', 5000)
  return <section className="container page"><h1>My orders</h1>
    <Feedback error={error} pending={!data} retry={reload} empty={data?.orders.length === 0 && 'You have no orders yet.'}/>
    {data?.orders.length > 0 && <div className="panel list">{data.orders.map((order) => <Link className="order-line" to={'/orders/' + order.id} key={order.id}>
      <div><strong>Order #{order.id}</strong><p>{date(order.created_at)}</p></div><Status status={order.order_status}/><strong>{money(order.total_amount)}</strong><ArrowRight size={18}/>
    </Link>)}</div>}
  </section>
}

export function Order() {
  const { id } = useParams()
  const { search } = useLocation()
  const { data, error, reload } = useResource('/orders/' + encodeURIComponent(id), 2500)
  const order = data?.order
  const placed = new URLSearchParams(search).get('placed') === '1'
  return <section className="container page"><Link to="/orders">← My orders</Link>
    <Feedback error={error} pending={!order} retry={reload}/>
    {order && <>
      {placed && <div className="confirmation" role="status"><PackageCheck/>Your order was received.</div>}
      <div className="section-heading"><h1>Order #{order.id}</h1><Status status={order.order_status}/></div>
      <p className="muted">{date(order.created_at)}</p>
      {order.order_status === 'PENDING' && <p>{order.processing_exhausted_at ? 'Processing needs review.' : 'Checking stock. This page refreshes automatically.'}</p>}
      {order.order_status === 'REJECTED' && <p>Stock was insufficient when your order was processed.</p>}
      <div className="split"><div className="panel list"><h2>Items</h2>{data.items.map((item) => <p key={item.id}>{item.quantity} × {item.name} · {money(item.unit_price)} each</p>)}</div>
        <div><Summary total={order.total_amount}/><div className="panel"><h2>Delivery</h2><p>{order.shipping_address.recipient}<br/>{order.shipping_address.line1}<br/>{order.shipping_address.city}, {order.shipping_address.state} {order.shipping_address.postalCode}</p><p>Cash on delivery · demo</p></div></div>
      </div>
    </>}
  </section>
}
