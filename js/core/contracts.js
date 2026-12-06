'use strict';

/**
 * @fileoverview Runtime type-checking and invariant contract assertions.
 * Provides compile-time-like safety in a zero-build vanilla JS project.
 */
(function (global) {
  const TG = global.TypingGame;

  /**
   * Custom error raised when a runtime type or invariant contract fails.
   */
  class ContractError extends Error {
    /**
     * @param {string} message
     */
    constructor(message) {
      super('[ContractError] ' + message);
      this.name = 'ContractError';
    }
  }

  const Contracts = {
    ContractError,

    /**
     * Assert an arbitrary boolean condition.
     * @param {boolean} condition
     * @param {string} message
     */
    assert(condition, message) {
      if (!condition) {
        throw new ContractError(message || 'Assertion failed');
      }
    },

    /**
     * Assert a value matches a primitive type ('string'|'number'|'boolean'|'function'|'object').
     * @param {*} value
     * @param {string} expectedType
     * @param {string} name
     */
    assertType(value, expectedType, name) {
      if (expectedType === 'array') {
        if (!Array.isArray(value)) {
          throw new ContractError(name + ' must be an array, got ' + typeof value);
        }
        return;
      }
      if (expectedType === 'object') {
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
          throw new ContractError(name + ' must be a plain object');
        }
        return;
      }
      if (typeof value !== expectedType) {
        throw new ContractError(name + ' must be ' + expectedType + ', got ' + typeof value);
      }
    },

    /**
     * Assert a value is a finite number (catches NaN and Infinity early).
     * @param {*} value
     * @param {string} name
     * @param {number} [min]
     * @param {number} [max]
     */
    assertFiniteNumber(value, name, min, max) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new ContractError(name + ' must be a finite number, got ' + String(value));
      }
      if (typeof min === 'number' && value < min) {
        throw new ContractError(name + ' must be >= ' + min + ', got ' + value);
      }
      if (typeof max === 'number' && value > max) {
        throw new ContractError(name + ' must be <= ' + max + ', got ' + value);
      }
    },

    /**
     * Assert a value is one of the allowed enum values.
     * @param {*} value
     * @param {Array<*>} allowed
     * @param {string} name
     */
    assertOneOf(value, allowed, name) {
      if (!allowed.includes(value)) {
        throw new ContractError(
          name + ' must be one of [' + allowed.join(', ') + '], got ' + String(value)
        );
      }
    },

    /**
     * Assert an object satisfies a shallow key->type schema.
     * @param {Object} obj
     * @param {Object<string, string>} schema
     * @param {string} name
     */
    assertShape(obj, schema, name) {
      Contracts.assertType(obj, 'object', name);
      const keys = Object.keys(schema);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const expected = schema[key];
        if (expected === 'finiteNumber') {
          Contracts.assertFiniteNumber(obj[key], name + '.' + key);
        } else {
          Contracts.assertType(obj[key], expected, name + '.' + key);
        }
      }
    }
  };

  TG.Core.Contracts = Contracts;
})(window);
