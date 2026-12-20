import type { Project } from '@typings/project.types'
import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * The project being looked at, shared by the header, the tabs and the phase screen.
 * `revision` grows every time the project is refreshed, so lists that depend on it know to reload.
 */
export const useProjectStore = defineStore('project', () => {
  const project = ref<Project | null>(null)
  const revision = ref(0)

  function setProject(next: Project): void {
    project.value = next
    revision.value += 1
  }

  return { project, revision, setProject }
})
