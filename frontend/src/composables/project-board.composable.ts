import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useResource } from '@composables/resource.composable'
import { fetchBoardProjects } from '@services/project-board.service'
import type { BoardProject, BoardTag } from '@typings/project-board.types'
import { countLabel, matchesAllWords } from '@utils/format.utils'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

const TEAM_FILTERS: [BoardTag, string][] = [
  ['deliveries', 'Com entregas pendentes'],
  ['client', 'Aguardando o cliente'],
]
const CLIENT_FILTERS: [BoardTag, string][] = [
  ['turn', 'Sua vez'],
  ['coordinator', 'Com o coordenador'],
  ['limeira', 'Aguardando a Limeira'],
]
const COMMON_FILTERS: [BoardTag, string][] = [
  ['paused', 'Pausados'],
  ['late', 'Fora do prazo'],
  ['archived', 'Arquivados'],
]
/** These two only exist when some project puts the person in that situation. */
const OPTIONAL_FILTERS: BoardTag[] = ['turn', 'coordinator']

const noProjects: BoardProject[] = []

/** The projects of the board, with the search, the stage and the situation filters. */
export function useProjectBoard() {
  const { me, isTeam, companyLabel } = useCurrentUser()
  const { canManageClients } = usePermissions()

  const {
    data: projects,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(
    () =>
      fetchBoardProjects({
        id: me.value?.id ?? '',
        isTeam: isTeam.value,
        canListClients: canManageClients.value,
        companyName: isTeam.value ? '' : companyLabel.value,
      }),
    noProjects,
  )

  // Another screen may arrive here already searching, such as "Ver projetos deste cliente".
  const route = useRoute()
  const query = ref(typeof route.query.busca === 'string' ? route.query.busca : '')
  const stage = ref('')
  const selected = ref<BoardTag[]>([])

  const filters = computed(() => {
    const options = [...(isTeam.value ? TEAM_FILTERS : CLIENT_FILTERS), ...COMMON_FILTERS]
    return options
      .map(([key, label]) => ({
        key,
        label,
        count: projects.value.filter((project) => project.tags.includes(key)).length,
        selected: selected.value.includes(key),
      }))
      .filter((option) => option.count > 0 || !OPTIONAL_FILTERS.includes(option.key))
  })

  const stages = computed(() => [...new Set(projects.value.map((project) => project.stageTitle))])

  const visible = computed(() =>
    projects.value.filter(
      (project) =>
        matchesAllWords(project.searchText, query.value) &&
        (selected.value.length === 0 || selected.value.some((tag) => project.tags.includes(tag))) &&
        (stage.value === '' || project.stageTitle === stage.value),
    ),
  )

  const resultText = computed(() => {
    const isFiltering = query.value.trim() || selected.value.length > 0 || stage.value
    if (!isFiltering) return ''
    return `${visible.value.length} de ${countLabel(projects.value.length, 'projeto', 'projetos')}`
  })

  function toggle(key: string): void {
    const tag = filters.value.find((option) => option.key === key)?.key
    if (!tag) return
    selected.value = selected.value.includes(tag)
      ? selected.value.filter((item) => item !== tag)
      : [...selected.value, tag]
  }

  function clear(): void {
    query.value = ''
    stage.value = ''
    selected.value = []
  }

  return {
    projects,
    visible,
    query,
    stage,
    stages,
    filters,
    resultText,
    toggle,
    clear,
    isFirstLoad,
    errorMessage,
    reload,
  }
}
