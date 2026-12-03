import { lazy, Suspense, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useResource, useStore } from '../context/store'
import { Feedback } from '../components/layout'
import { money } from '../services/api'
import { Status } from './customer'

const SalesChart = lazy(() => import('../components/sales-chart'))

export function AdminLayout() {
  return <section className="container page"><span className="eyebrow">STORE ADMINISTRATION</span><h1>Operations</h1>
    <nav className="admin-nav" aria-label="Administrator navigation"><NavLink end to="/admin">Overview</NavLink><NavLink to="/admin/products">Products</NavLink><NavLink to="/admin/inventory">Inventory</NavLink><NavLink to="/admin/orders">Orders</NavLink></nav>
    <Outlet/>
  </section>
}

export function Dashboard() {
  const { data, error, reload } = useResource('/admin/dashboard', 10000)
  const metrics = data?.metrics
  return <>
    <Feedback error={error} retry={reload} pending={!data}/>
    {data && <>
      <div className="metrics">{[
        ['Products', metrics.products], ['Customers', metrics.customers], ['Orders', metrics.orders],
        ['Confirmed sales', money(metrics.sales)], ['Pending', metrics.pending],
        ['Confirmed', metrics.confirmed], ['Rejected', metrics.rejected], ['Low stock', metrics.lowStock]
      ].map(([label, value]) => <div className="panel" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <div className="panel chart"><h2>Confirmed sales · last 7 days</h2>
        <Suspense fallback={<Feedback pending/>}><SalesChart sales={data.sales}/></Suspense>
      </div>
      <div className="split equal"><div className="panel list"><h2>Recent orders</h2><OrderTable orders={data.recentOrders}/></div>
        <div className="panel list"><h2>Low-stock products</h2>{data.lowStockProducts.length === 0 ? <p>No low-stock products.</p> :
          data.lowStockProducts.map((item) => <div className="inventory-line" key={item.id}><strong>{item.name}</strong><span>{item.available_quantity} left</span></div>)}</div></div>
    </>}
  </>
}

function OrderTable({ orders, details = false }) {
  if (!orders.length) return <p>No orders to display.</p>
  return <div className="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Total</th>{details && <th>Processing</th>}</tr></thead>
    <tbody>{orders.map((order) => <tr key={order.id}><td>#{order.id}</td><td>{order.customer}</td><td><Status status={order.order_status}/></td><td>{money(order.total_amount)}</td>
      {details && <td>{order.processing_exhausted_at ? 'Needs review' : order.order_status === 'PENDING' ? `${order.processing_attempts} failed attempts` : 'Complete'}</td>}</tr>)}</tbody>
  </table></div>
}

export function AdminOrders() {
  const [status, setStatus] = useState('')
  const { data, error, reload } = useResource('/admin/orders' + (status ? '?status=' + status : ''), 5000)
  return <div className="panel form"><h2>Orders</h2><label>Status<select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
    <option value="">All orders</option><option>PENDING</option><option>CONFIRMED</option><option>REJECTED</option>
  </select></label><Feedback error={error} retry={reload} pending={!data}/>{data && <OrderTable orders={data.orders} details/>}</div>
}

export function Inventory() {
  const { data, error, reload } = useResource('/admin/inventory')
  return <div className="panel list"><h2>Inventory</h2><Feedback error={error} retry={reload} pending={!data} empty={data?.products.length === 0 && 'No inventory records.'}/>
    {data?.products.map((item) => <InventoryRow key={`${item.id}:${item.available_quantity}`} item={item} reload={reload}/>)}
  </div>
}

function InventoryRow({ item, reload }) {
  const { request, setNotice } = useStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <form className="inventory-line" onSubmit={async (event) => {
    event.preventDefault()
    const quantity = Number(new FormData(event.currentTarget).get('quantity'))
    setBusy(true)
    setError('')
    try {
      await request('/admin/inventory/' + item.id, { method: 'PUT', body: { quantity, expectedQuantity: item.available_quantity } })
      reload()
      setNotice('Inventory updated.')
    } catch (failure) { setError(failure.message); if (failure.status === 409) reload() } finally { setBusy(false) }
  }}>
    <strong>{item.name} {!item.is_active && <small>· Retired</small>}</strong>
    <label><span className="sr-only">Available quantity for {item.name}</span><input type="number" name="quantity" min="0" max="1000000" required defaultValue={item.available_quantity}/></label>
    <button className="button secondary" disabled={busy}>Save</button><Feedback error={error}/>
  </form>
}

const categories = ['Headphones', 'Laptops', 'Smartphones', 'Keyboards', 'Monitors', 'Gaming', 'Accessories']

export function ProductsAdmin() {
  const { request, setNotice } = useStore()
  const { data, error, reload } = useResource('/admin/inventory')
  const [selection, setSelection] = useState(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(method, body, id) {
    setBusy(true)
    setFailure('')
    try {
      await request('/products' + (id ? '/' + id : ''), { method, body })
      setSelection(null)
      reload()
      setNotice(method === 'DELETE' ? 'Product retired.' : 'Product saved.')
    } catch (error) { setFailure(error.message) } finally { setBusy(false) }
  }
  return <div className="split equal"><div className="panel list"><div className="section-heading"><h2>Products</h2><button className="button secondary" onClick={() => { setSelection({}); setFailure('') }}>New product</button></div>
    <Feedback error={error} retry={reload} pending={!data} empty={data?.products.length === 0 && 'No products.'}/>
    {data?.products.map((item) => <div className="inventory-line" key={item.id}><strong>{item.name}{!item.is_active && ' · Retired'}</strong><button className="text-button" onClick={() => { setSelection(item); setFailure('') }}>Edit</button></div>)}</div>
    {selection && <form key={selection.id || 'new'} className="panel form" onSubmit={(event) => {
      event.preventDefault()
      const body = Object.fromEntries(new FormData(event.currentTarget))
      body.isActive = body.isActive === 'on'
      save(selection.id ? 'PUT' : 'POST', body, selection.id)
    }}>
      <h2>{selection.id ? 'Edit product' : 'New product'}</h2>
      <label>Name<input name="name" required maxLength={120} defaultValue={selection.name}/></label>
      <label>Category<select aria-label="Category" name="category" defaultValue={selection.category}>{categories.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label>Description<textarea name="description" required maxLength={2000} defaultValue={selection.description}/></label>
      <label>Price (₹)<input name="price" type="number" step="0.01" min="0.01" max="9999999.99" required defaultValue={selection.price}/></label>
      <label>Image path<input name="imageUrl" required maxLength={500} defaultValue={selection.image_url || '/images/accessories.webp'}/></label>
      <label className="check"><input name="isActive" type="checkbox" defaultChecked={selection.is_active ?? true}/> Active</label>
      <Feedback error={failure}/><button className="button" disabled={busy}>Save product</button>
      {selection.id && selection.is_active && <button className="button secondary" type="button" disabled={busy} onClick={() => {
        if (window.confirm(`Retire ${selection.name} from the catalogue?`)) save('DELETE', undefined, selection.id)
      }}>Retire product</button>}
      <button className="text-button" type="button" onClick={() => setSelection(null)}>Close editor</button>
    </form>}
  </div>
}
