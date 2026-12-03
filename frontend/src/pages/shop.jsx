import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Gamepad2, Headphones, Keyboard, Laptop, Monitor, Smartphone, Usb, Plus } from 'lucide-react'
import { useResource, useStore } from '../context/store'
import { Feedback } from '../components/layout'
import { money } from '../services/api'
import { useParams } from 'react-router-dom'

const categories = [
  ['Headphones', Headphones], ['Laptops', Laptop], ['Smartphones', Smartphone],
  ['Keyboards', Keyboard], ['Monitors', Monitor], ['Gaming', Gamepad2], ['Accessories', Usb]
]

function Add({ product, full = false }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { user, add } = useStore()
  const navigate = useNavigate()
  return <div><button className={full ? 'button' : 'add'} disabled={busy || product.available_quantity < 1}
    aria-label={`Add ${product.name} to bag`} onClick={async () => {
      if (!user) { navigate('/login', { state: { from: '/products/' + product.id } }); return }
      setBusy(true)
      setError('')
      try { await add(product.id) } catch (failure) { setError(failure.message) } finally { setBusy(false) }
    }}>{full ? (busy ? 'Adding…' : 'Add to bag') : <Plus size={19}/>}</button>
    {error && <p role="alert" className="inline-error">{error}</p>}</div>
}

function ProductGrid({ products }) {
  return <div className="product-grid">{products.map((product) => <article className="product-card" key={product.id}>
    <Link className="product-image" to={`/products/${product.id}`}><img src={product.image_url} alt={product.name} loading="lazy"/></Link>
    <div className="product-copy">
      <span className="eyebrow">{product.category}</span>
      <h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3>
      <span className={product.available_quantity > 0 ? 'stock' : 'out'}>{product.available_quantity > 0 ? 'In stock' : 'Out of stock'}</span>
      <div className="product-price"><strong>{money(product.price)}</strong><Add product={product}/></div>
    </div>
  </article>)}</div>
}

function HomeProducts({ title, path }) {
  const { data, error, reload } = useResource(path)
  return <section className="container home-section">
    <div className="section-heading"><h2>{title}</h2><Link to="/products">View all <ArrowRight size={16}/></Link></div>
    <Feedback error={error} pending={!data} retry={reload} empty={data?.products.length === 0 && 'No products available.'}/>
    {data && <ProductGrid products={data.products}/>}
  </section>
}

export function Home() {
  return <>
    <section className="container hero-wrap"><div className="hero">
      <div className="hero-copy"><span className="eyebrow">THE AUDIO EDIT</span><h1>Sound worth<br/>tuning in for.</h1><p>Find headphones and earbuds for your commute, your desk, and your downtime.</p><Link className="button hero-button" to="/products?category=Headphones">Shop audio <ArrowRight size={18}/></Link></div>
    </div></section>
    <section className="container home-section">
      <div className="section-heading"><h2>Shop by category</h2></div>
      <div className="category-grid">{categories.map(([name, Icon]) => <Link to={'/products?category=' + name} key={name}><Icon size={24}/><span>{name}</span></Link>)}</div>
    </section>
    <HomeProducts title="Featured products" path="/products?sort=featured&limit=4"/>
    <HomeProducts title="Popular products" path="/products?sort=popular&limit=4"/>
  </>
}

export function Catalogue() {
  const [params, setParams] = useSearchParams()
  const { data, error, reload } = useResource('/products?' + params.toString())
  return <section className="container page">
    <span className="eyebrow">THE STORE</span><h1>Shop electronics</h1>
    <form key={params.toString()} className="filters panel" onSubmit={(event) => {
      event.preventDefault()
      const next = new URLSearchParams()
      for (const [name, value] of new FormData(event.currentTarget)) if (value.trim()) next.set(name, value.trim())
      setParams(next)
    }}>
      <label>Search<input name="q" defaultValue={params.get('q') || ''} maxLength={100} placeholder="Product name"/></label>
      <label>Category<select aria-label="Category" name="category" defaultValue={params.get('category') || ''}><option value="">All categories</option>{categories.map(([name]) => <option key={name}>{name}</option>)}</select></label>
      <label>Maximum price (₹)<input name="maxPrice" type="number" min="0" step="0.01" defaultValue={params.get('maxPrice') || ''}/></label>
      <label>Sort<select aria-label="Sort" name="sort" defaultValue={params.get('sort') || ''}><option value="">Newest</option><option value="price-asc">Price low to high</option><option value="price-desc">Price high to low</option><option value="popular">Popular</option></select></label>
      <button className="button">Apply</button><Link to="/products">Clear</Link>
    </form>
    <Feedback error={error} retry={reload} pending={!data} empty={data?.products.length === 0 && 'No products match your filters.'}/>
    {data && <><p className="muted">{data.products.length} products</p><ProductGrid products={data.products}/></>}
  </section>
}

export function Product() {
  const { id } = useParams()
  const { data, error, reload } = useResource('/products/' + encodeURIComponent(id))
  const product = data?.product
  return <section className="container page">
    <Link to="/products">← All products</Link>
    <Feedback pending={!data} error={error} retry={reload}/>
    {product && <div className="product-detail">
      <img src={product.image_url} alt={product.name}/>
      <div><span className="eyebrow">{product.category}</span><h1>{product.name}</h1><p>{product.description}</p><strong className="detail-price">{money(product.price)}</strong>
      <p>{product.available_quantity > 0 ? `${product.available_quantity} available` : 'Out of stock'}</p><Add product={product} full/></div>
    </div>}
  </section>
}
