#!/usr/bin/env node

/**
 * Main entry point for the Node.js project
 */

console.log('Hello, Node.js!');
console.log('Welcome to your new Node.js project!');

// Example function
function greet(name = 'World') {
    return `Hello, ${name}!`;
}

// Example usage
console.log(greet('Node.js Developer'));

// Export for potential use as a module
module.exports = {
    greet
};
