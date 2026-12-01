export function createControls(react) {
  const h = react.createElement
    function Field(props) {
      const id = react.useId()
      let count = 0
      function labelControl(child) {
        if (Array.isArray(child)) return child.map(labelControl)
        if (!child || typeof child !== 'object' || !child.type) return child
        const control = [TextInput, Select, ColorInput, Range, 'input', 'textarea', 'select'].includes(child.type)
        const next = { ...child.props }
        if (control) {
          next.id = count++ ? id + '-' + count : id
          next.name ||= next.id
          next['aria-labelledby'] = id + '-label'
          if (props.hint) next['aria-describedby'] = id + '-hint'
        } else if (next.children) next.children = labelControl(next.children)
        if (child.key != null) next.key = child.key
        const children = next.children
        delete next.children
        return Array.isArray(children) ? h(child.type, next, ...children) : h(child.type, next, children)
      }
      return h('div', { className: '__ss_field' },
        h('label', { className: '__ss_label', id: id + '-label', htmlFor: id }, props.label),
        labelControl(props.children),
        props.hint ? h('div', { className: '__ss_hint', id: id + '-hint' }, props.hint) : null
      )
    }

    function TextInput(props) {
      return h('input', {
        className: '__ss_input' + (props.mono ? ' __ss_inputMono' : ''),
        type: 'text',
        id: props.id, name: props.name,
        'aria-labelledby': props['aria-labelledby'], 'aria-describedby': props['aria-describedby'],
        value: props.value == null ? '' : String(props.value),
        placeholder: props.placeholder || '',
        maxLength: props.maxLength || 64,
        spellCheck: false,
        onChange: (e) => props.onChange(e.target.value)
      })
    }

    function Select(props) {
      return h('select', {
        className: '__ss_select',
        id: props.id, name: props.name,
        'aria-labelledby': props['aria-labelledby'], 'aria-describedby': props['aria-describedby'],
        value: props.value,
        onChange: (e) => props.onChange(e.target.value)
      }, props.options.map((o) => h('option', { key: o[0], value: o[0] }, o[1])))
    }

    function Check(props) {
      const id = react.useId()
      return h('label', { className: '__ss_check' },
        h('input', {
          type: 'checkbox',
          id, name: props.name || id,
          'aria-labelledby': id + '-label', 'aria-describedby': props.hint ? id + '-hint' : undefined,
          checked: !!props.checked,
          onChange: (e) => props.onChange(e.target.checked)
        }),
        h('span', { className: '__ss_checkText' },
          h('span', { id: id + '-label' }, props.label),
          props.hint ? h('span', { className: '__ss_hint', id: id + '-hint' }, props.hint) : null
        )
      )
    }

    function ColorInput(props) {
      return h('input', {
        className: '__ss_swatch',
        type: 'color',
        id: props.id, name: props.name,
        'aria-labelledby': props['aria-labelledby'], 'aria-describedby': props['aria-describedby'],
        value: props.value,
        onChange: (e) => props.onChange(e.target.value)
      })
    }

    function Range(props) {
      return h('div', { className: '__ss_row' },
        h('input', {
          type: 'range',
          id: props.id, name: props.name,
          'aria-labelledby': props['aria-labelledby'], 'aria-describedby': props['aria-describedby'],
          min: props.min, max: props.max, step: props.step || 0.05,
          value: props.value,
          style: { flex: '1 1 200px' },
          onChange: (e) => props.onChange(Number(e.target.value))
        }),
        h('span', { className: '__ss_status' }, props.display)
      )
    }


  return { Field, TextInput, Select, Check, ColorInput, Range }
}
