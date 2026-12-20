import { clone, wait } from '@services/mocks/clock.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { buildTasks } from '@services/mocks/tasks.mock'
import type { Task } from '@typings/task.types'

/** What the signed-in person must do next, across every project and proposal they can see. */
export async function fetchTasks(): Promise<Task[]> {
  await wait(160)
  return clone(buildTasks(requireMockUser()))
}
