import type { NotificationPreferences } from '@typings/auth.types'
import type { Client, Designer, Person } from '@typings/people.types'
import { day } from './clock.mock'

export const CLIENT_ANA = 'c1'
export const CLIENT_LAGOA = 'c2'

export const clients: Client[] = [
  {
    id: CLIENT_ANA,
    cnpj: '12.345.678/0001-90',
    legalName: 'Construtora Exemplo S.A.',
    tradeName: 'Construtora Exemplo',
    city: 'Rio de Janeiro, RJ',
    emailDomain: 'exemplo.com.br',
    since: day(-140),
    active: true,
  },
  {
    id: CLIENT_LAGOA,
    cnpj: '98.765.432/0001-10',
    legalName: 'Lagoa Incorporadora Ltda.',
    tradeName: 'Lagoa Incorporadora',
    city: 'Rio de Janeiro, RJ',
    emailDomain: 'lagoaincorp.com.br',
    since: day(-25),
    active: true,
  },
]

function person(
  base: Partial<Person> & Pick<Person, 'id' | 'name' | 'email' | 'role' | 'side'>,
): Person {
  return {
    clientId: null,
    phone: '',
    active: true,
    canAddPeople: false,
    professionalRegistration: '',
    hasPassword: true,
    invitationPending: false,
    ...base,
  }
}

export const users: Person[] = [
  person({
    id: 'u-ana',
    name: 'Ana Costa',
    email: 'ana.costa@exemplo.com.br',
    phone: '(21) 99812-4410',
    role: 'master',
    side: 'client',
    clientId: CLIENT_ANA,
    canAddPeople: true,
  }),
  person({
    id: 'u-carlos',
    name: 'Carlos Mendes',
    email: 'carlos.mendes@exemplo.com.br',
    phone: '(21) 98744-2201',
    role: 'staff',
    side: 'client',
    clientId: CLIENT_ANA,
  }),
  person({
    id: 'u-julia',
    name: 'Júlia Prado',
    email: 'julia.prado@exemplo.com.br',
    phone: '(21) 99650-7718',
    role: 'staff',
    side: 'client',
    clientId: CLIENT_ANA,
  }),
  person({
    id: 'u-bruno',
    name: 'Bruno Reis',
    email: 'bruno.reis@exemplo.com.br',
    phone: '(21) 99133-0954',
    role: 'finance',
    side: 'client',
    clientId: CLIENT_ANA,
  }),
  person({
    id: 'u-marcos',
    name: 'Marcos Alves',
    email: 'marcos.alves@exemplo.com.br',
    phone: '(21) 99420-3187',
    role: 'manager',
    side: 'client',
    clientId: CLIENT_ANA,
  }),
  person({
    id: 'u-fernanda',
    name: 'Fernanda Lima',
    email: 'fernanda.lima@exemplo.com.br',
    role: 'staff',
    side: 'client',
    clientId: CLIENT_ANA,
    hasPassword: false,
    invitationPending: true,
  }),
  person({
    id: 'u-marcelo',
    name: 'Marcelo Duarte',
    email: 'marcelo.duarte@lagoaincorp.com.br',
    phone: '(21) 98877-3301',
    role: 'master',
    side: 'client',
    clientId: CLIENT_LAGOA,
    canAddPeople: true,
  }),
  person({
    id: 's-pedro',
    name: 'Eng. Pedro Leonardo',
    email: 'pedro.leonardo@limeira.eng.br',
    phone: '(21) 99000-1001',
    role: 'master',
    side: 'limeira',
    professionalRegistration: 'CREA-RJ 2012345678',
  }),
  person({
    id: 's-beatriz',
    name: 'Eng. Beatriz Moura',
    email: 'beatriz.moura@limeira.eng.br',
    phone: '(21) 99000-1002',
    role: 'manager',
    side: 'limeira',
  }),
  person({
    id: 's-rafael',
    name: 'Eng. Rafael Souza',
    email: 'rafael.souza@limeira.eng.br',
    phone: '(21) 99000-1003',
    role: 'staff',
    side: 'limeira',
    professionalRegistration: 'CREA-RJ 2016543210',
  }),
]

export const designers: Designer[] = [
  {
    id: 'd-marina',
    name: 'Arq. Marina Lopes',
    formation: 'Arquiteta e urbanista',
    professionalRegistration: 'CAU A123456-7',
    active: true,
  },
  {
    id: 'd-carla',
    name: 'Eng. Carla Nunes',
    formation: 'Engenheira eletricista',
    professionalRegistration: 'CREA-RJ 2019876543',
    active: true,
  },
]

export const defaultPreferences: NotificationPreferences = {
  email: true,
  whats: true,
  pend: true,
  rev: true,
  resp: true,
}

/** Demo login: any password is accepted. */
export const DEMO_PASSWORD_HINT = 'qualquer senha'
