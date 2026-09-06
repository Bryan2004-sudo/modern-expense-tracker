import { fireEvent, render, screen } from '@testing-library/react';
import { RecurringForm } from './recurring-form';
describe('recurring schedule form', () => {
  it('explains catch-up behavior and does not silently submit missing references', () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(
      <RecurringForm
        accounts={[]}
        categories={[]}
        defaultTimeZone="Asia/Manila"
        busy={false}
        onCancel={jest.fn()}
        onSave={onSave}
      />,
    );
    expect(screen.getByText(/past start date/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /create schedule/i }));
    expect(onSave).not.toHaveBeenCalled();
  });
});
