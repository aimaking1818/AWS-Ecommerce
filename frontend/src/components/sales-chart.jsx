import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { money } from '../services/api'

export default function SalesChart({ sales }) {
  return <ResponsiveContainer width="100%" height={240}><BarChart data={sales}>
          <CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="day" tickFormatter={(value) => value.slice(5)}/>
          <YAxis width={85} tickFormatter={money}/><Tooltip formatter={(value) => [money(value), 'Confirmed sales']}/>
          <Bar dataKey="total" fill="#a84427" radius={[5, 5, 0, 0]}/>
        </BarChart></ResponsiveContainer>
}
