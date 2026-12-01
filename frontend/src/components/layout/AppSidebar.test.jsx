import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AppSidebar from '@/components/layout/AppSidebar'
import { roleOptions, workspacePath } from '@/app/navigation'

describe.each(roleOptions)('$label navigation', (roleConfig) => {
  it('shows the configured role links and marks overview as current', () => {
    render(
      <MemoryRouter initialEntries={[workspacePath(roleConfig.id)]}>
        <AppSidebar roleConfig={roleConfig} />
      </MemoryRouter>,
    )

    const navigation = screen.getByRole('navigation', { name: `${roleConfig.label} navigation` })
    for (const item of roleConfig.navigation) {
      expect(within(navigation).getByRole('link', { name: item.label })).toBeInTheDocument()
    }
    expect(within(navigation).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
  })
})
