import { afterEach, expect, test } from 'bun:test';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { Form, type FormInstance } from 'antd';
import { type FieldSchema, VALUE_FIELD } from '../admin-config.logic';
import { SchemaField } from './schema-field';

afterEach(cleanup);

const schema: FieldSchema = {
  type: 'object',
  properties: [
    {
      name: 'accounts',
      type: 'array',
      items: {
        type: 'object',
        properties: [
          { name: 'userId', type: 'integer', required: true, minimum: 1 },
          { name: 'version', type: 'string', required: true },
        ],
      },
    },
  ],
};

function setup(account: Record<string, unknown>) {
  let form!: FormInstance;
  function Fields() {
    [form] = Form.useForm();
    return (
      <Form
        form={form}
        initialValues={{ [VALUE_FIELD]: { accounts: [account] } }}
      >
        <SchemaField
          schema={schema}
          name={[VALUE_FIELD]}
          path={[]}
          locale="en"
          stored={undefined}
          label={null}
        />
      </Form>
    );
  }
  const view = render(<Fields />);
  /** Names of the fields that fail validation. */
  const invalidFields = async () => {
    let names: unknown[] = [];
    await act(async () => {
      names = await form.validateFields().then(
        () => [],
        (error) =>
          error.errorFields.map((field: { name: unknown[] }) =>
            field.name.at(-1),
          ),
      );
    });
    return names;
  };
  return { ...view, invalidFields };
}

test('a required integer accepts the number typed into it', async () => {
  const { getByRole, invalidFields } = setup({ version: '1.0.0' });
  fireEvent.change(getByRole('spinbutton'), { target: { value: '25757' } });
  expect(await invalidFields()).toEqual([]);
});

test('required fields reject missing and blank values', async () => {
  const { invalidFields } = setup({ version: '  ' });
  expect(await invalidFields()).toEqual(['userId', 'version']);
});
