import { useState } from 'react'
import { update, replace, currentUser } from '../persistence-sync/store'
import { Btn, Field, Title, Card } from '../ui-components/ui'
import { Shell } from '../ui-components/Shell'
import type { Profile } from '../../types'

export function Onboarding({ edit }: { edit?: boolean }) {
  const u = currentUser(); const [p, setP] = useState<Profile>(u?.profile || { nome: u?.nome || '', matricula: u?.tel || '', cargo: '', equipe: u?.equipe || '', gerente: '', supervisor: '', lojas: '' })
  const [pw, setPw] = useState('')
  const k = (key: keyof Profile, label: string) => <Field label={label}><input value={p[key]} onChange={e => setP({ ...p, [key]: e.target.value })} /></Field>
  return <Shell showBrands={false} hideBack={!edit}><Title sub={edit ? 'Editar ficha operacional' : 'Preencha uma única vez. Dá para editar depois no Perfil.'}>Ficha Operacional</Title>
    <Card>{k('nome', 'Nome completo')}{k('matricula', 'Matrícula')}{k('cargo', 'Função / Cargo')}{k('equipe', 'Equipe / Região')}{k('gerente', 'Gerente')}{k('supervisor', 'Supervisor')}{k('lojas', 'Lojas atendidas')}
      {edit && <Field label="Nova senha (opcional)"><input type="password" value={pw} onChange={e => setPw(e.target.value)} placeholder="deixe vazio para manter" /></Field>}
      <Btn onClick={async () => { const { hash } = await import('../ui-components/format'); const np = pw ? await hash('pw:' + pw) : ''; update(s => { const me = s.users.find(x => x.id === s.session.userId); if (me) { me.profile = p; me.onboarded = true; if (np) me.senha = np; s.users = [...s.users] } s.profile = p }); import('../persistence-sync/remote').then(r => r.pushRegistry().catch(() => {})); replace('clients') }}>Salvar e continuar</Btn></Card></Shell>
}
