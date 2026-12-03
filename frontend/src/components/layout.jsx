import { useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Cloud, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react'
import { useStore } from '../context/store'

export function Layout() {
  const { user, cart, notice, logout } = useStore()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const count = cart?.items?.reduce((sum, item) => sum + item.quantity, 0) || 0
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <div className="announcement">Electronics for work, play, and everything in between</div>
    <header className="header">
      <div className="container header-row">
        <Link className="brand" to="/"><Cloud size={26}/>CloudCommerce</Link>
        <nav className={'primary ' + (open ? 'open' : '')} aria-label="Main navigation">
          <NavLink to="/" end onClick={() => setOpen(false)}>Home</NavLink>
          <NavLink to="/products" onClick={() => setOpen(false)}>Shop</NavLink>
          <NavLink to="/orders" onClick={() => setOpen(false)}>Orders</NavLink>
          {user?.role === 'admin' && <NavLink to="/admin" onClick={() => setOpen(false)}>Admin</NavLink>}
        </nav>
        <form className="search" role="search" onSubmit={(event) => {
          event.preventDefault()
          setOpen(false)
          navigate(query.trim() ? '/products?q=' + encodeURIComponent(query.trim()) : '/products')
        }}>
          <input aria-label="Search products" placeholder="Search electronics" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)}/>
          <button aria-label="Search"><Search size={18}/></button>
        </form>
        <details className="account">
          <summary aria-label="Account menu"><UserRound size={20}/></summary>
          <div>{user ? <>
            <Link to="/profile">My profile</Link>
            <Link to="/orders">My orders</Link>
            <button onClick={() => { logout(); navigate('/') }}>Sign out</button>
          </> : <><Link to="/login">Sign in</Link><Link to="/register">Create account</Link></>}</div>
        </details>
        <Link className="bag" to="/cart" aria-label={`Shopping bag, ${count} items`}><ShoppingBag size={21}/><span>{count}</span></Link>
        <button className="mobile-menu icon-button" aria-expanded={open} aria-label="Toggle navigation" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
      </div>
    </header>
    <main id="main"><Outlet/></main>
    <footer><div className="container footer-row"><div><Link className="brand" to="/"><Cloud size={24}/>CloudCommerce</Link><p>Electronics storefront and order processing demo.</p></div><nav aria-label="Footer"><Link to="/products">Shop electronics</Link><Link to="/orders">Track orders</Link><Link to="/profile">Account</Link></nav><span>Prices in INR · Cash on delivery demo</span></div></footer>
    <div className={notice ? 'toast' : 'sr-only'} role="status">{notice}</div>
  </>
}

export function Protected({ admin = false }) {
  const { user, initializing, sessionError } = useStore()
  const location = useLocation()
  if (initializing) return <div className="container page"><Feedback pending/></div>
  if (sessionError) return <div className="container page"><Feedback error={sessionError} retry={() => locationReload()}/></div>
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace/>
  if (admin && user.role !== 'admin') return <div className="container page"><h1>Administrator access required</h1><Link to="/">Back to store</Link></div>
  return <Outlet/>
}

function locationReload() { window.location.reload() }

export function Feedback({ error, pending, retry, empty }) {
  if (error) return <div className="feedback error" role="alert">{error} {retry && <button className="text-button" onClick={retry}>Try again</button>}</div>
  if (pending) return <p className="feedback" role="status">Loading…</p>
  if (empty) return <p className="feedback">{empty}</p>
  return null
}
