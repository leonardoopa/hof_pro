import assert from 'node:assert/strict'
import { formatCpf, isValidCpf, maskCpf, onlyDigits } from './cpf.js'

// CPFs gerados só para teste (dígitos verificadores válidos, de ninguém).
assert.equal(maskCpf('52998224725'), '529.982.247-25')
assert.equal(maskCpf('5299'), '529.9')
assert.equal(maskCpf('529982'), '529.982')
assert.equal(maskCpf('5299822'), '529.982.2')
assert.equal(maskCpf('529982247'), '529.982.247')
assert.equal(maskCpf('5299822472'), '529.982.247-2')
assert.equal(maskCpf('529.982.247-251234'), '529.982.247-25') // corta em 11 dígitos
assert.equal(maskCpf('529.982.247-25').length, 14)
assert.equal(maskCpf(''), '')
assert.equal(maskCpf('abc'), '')
assert.equal(onlyDigits(' 529.982.247-25 '), '52998224725')
assert.equal(formatCpf('52998224725'), '529.982.247-25')
assert.equal(formatCpf(''), '')
assert.equal(formatCpf(null), '')
assert.ok(isValidCpf('529.982.247-25'))
assert.ok(isValidCpf('52601815906'))
assert.ok(!isValidCpf('529.982.247-24'))
assert.ok(!isValidCpf('111.111.111-11'))
assert.ok(!isValidCpf('000.000.000-00'))
assert.ok(!isValidCpf('529.982.247'))
assert.ok(!isValidCpf(''))
console.log('cpf.check ok')
