import { ChevronDown, Package, Plus, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import AttentionList from '../inventory/AttentionList'
import { HistoryModal, RecallModal } from '../inventory/LotRecords'
import ProductSection from '../inventory/ProductSection'
import { count, findStock, stockByProduct, stockSentence } from '../inventory/stock'
import { AdjustModal, LotModal, ProductModal } from '../inventory/StockForms'

const SEARCH_ABOVE = 8 // até oito produtos a lista se lê inteira

/** Produtos, lotes e avisos de validade, lidos juntos. */
function useStock() {
  const [stock, setStock] = useState(null)
  const [error, setError] = useState(null)
  const load = useCallback(
    () =>
      Promise.all([api.inventory.products(), api.inventory.lots(), api.inventory.alerts()]).then(([products, lots, alerts]) => {
        setStock({ products, lots, alerts })
        setError(null)
      }, setError),
    [],
  )
  useEffect(() => {
    load()
  }, [load])
  return { stock, error, setError, load }
}

export default function InventoryPage() {
  const { stock, error, setError, load } = useStock()
  const [open, setOpen] = useState(null) // janela aberta: { window, lot }
  const [query, setQuery] = useState('')
  const [withInactive, setWithInactive] = useState(false)
  const [toast, toastNode] = useToast()
  const search = useRef(null)

  const openWindow = (window, lot) => setOpen({ window, lot })
  const close = () => setOpen(null)
  const saved = (text) => () => {
    close()
    load()
    toast(text)
  }

  const setActive = async (product, active, undo = true) => {
    try {
      await api.inventory.updateProduct(product.id, { active })
      await load()
      toast(active ? 'Produto reativado' : 'Produto desativado', undo ? { label: 'Desfazer', run: () => setActive(product, !active, false) } : null)
    } catch (err) {
      setError(err)
    }
  }

  const groups = stock ? stockByProduct(stock.products, stock.lots) : []
  const active = groups.filter((g) => g.product.active)
  const inactive = groups.filter((g) => !g.product.active)
  const found = query.trim() ? findStock([...active, ...inactive], query) : null
  const section = (group) => <ProductSection key={group.product.id} group={group} soon={stock.alerts.window_days} onOpen={openWindow} onActive={setActive} />

  return (
    <div className="inventory">
      <header className="stock-head">
        <h1>Estoque</h1>
        <p className="page-says stock-says" role="status">
          {stock ? stockSentence(stock) : !error && 'Carregando…'}
        </p>
        {groups.length > 0 && (
          <div className="stock-new">
            <button type="button" className={`btn ${active.length ? '' : 'primary thumb'}`.trim()} onClick={() => openWindow('product')}>
              <Plus size={16} aria-hidden="true" /> Novo produto
            </button>
            {active.length > 0 && (
              <button type="button" className="btn primary thumb" onClick={() => openWindow('lot')}>
                <Plus size={16} aria-hidden="true" /> Entrada de lote
              </button>
            )}
          </div>
        )}
      </header>

      <ErrorList error={error} />
      {!stock && error && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            setError(null)
            load()
          }}
        >
          Tentar de novo
        </button>
      )}
      {!stock && !error && <Skeleton rows={5} />}

      {stock && !groups.length && (
        <div className="empty-state">
          <Package size={26} aria-hidden="true" />
          <h2>Cadastre o primeiro produto</h2>
          <p>Informe a marca, o nome e o primeiro lote, com validade e quantidade. Daí em diante o saldo diminui sozinho quando um plano é marcado como aplicado.</p>
          <button type="button" className="btn primary" onClick={() => openWindow('product')}>
            <Plus size={16} aria-hidden="true" /> Novo produto
          </button>
        </div>
      )}

      {stock && <AttentionList alerts={stock.alerts} onOpen={openWindow} />}

      {groups.length > SEARCH_ABOVE && (
        <div className="toolbar">
          <label className="search">
            <Search size={17} aria-hidden="true" />
            <input
              ref={search}
              type="search"
              className="input"
              placeholder="Buscar por nome ou lote"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar por nome ou lote"
            />
          </label>
          <span className="sr-only" role="status">
            {found && count(found.length, 'produto encontrado', 'produtos encontrados')}
          </span>
        </div>
      )}

      {found && !found.length && (
        <div className="empty">
          <p>Nenhum produto ou lote com “{query.trim()}”.</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setQuery('')
              search.current.focus()
            }}
          >
            Limpar busca
          </button>
        </div>
      )}
      {(found ?? active).map(section)}

      {!found && inactive.length > 0 && (
        <button type="button" className={`btn ghost small stock-fold inactive ${withInactive ? 'open' : ''}`.trim()} onClick={() => setWithInactive(!withInactive)}>
          <ChevronDown size={16} aria-hidden="true" /> {withInactive ? 'Esconder' : 'Mostrar'} {count(inactive.length, 'produto desativado', 'produtos desativados')}
        </button>
      )}
      {!found && withInactive && inactive.map(section)}

      {open?.window === 'product' && <ProductModal onClose={close} onSaved={saved('Produto salvo')} />}
      {open?.window === 'lot' && <LotModal products={active.map((g) => g.product)} onClose={close} onSaved={saved('Entrada registrada')} />}
      {open?.window === 'adjust' && <AdjustModal lot={open.lot} onClose={close} onSaved={saved('Saldo salvo')} />}
      {open?.window === 'history' && <HistoryModal lot={open.lot} onClose={close} />}
      {open?.window === 'people' && <RecallModal lot={open.lot} onClose={close} />}
      {toastNode}
    </div>
  )
}
