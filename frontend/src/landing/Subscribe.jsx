import { salesLink } from './sales'

export default function Subscribe({ plan, className = 'btn primary', children = 'Assinar' }) {
  return (
    <a className={className} href={salesLink(plan)} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}
